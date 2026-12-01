import { randomUUID } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { Pool } from 'pg'
import { hasValidSession } from './session.js'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
  max: 2,
})
const resources = {
  events: {
    table: 'school_events',
    fields: ['title', 'description', 'event_date', 'location', 'category', 'coordinator_id'],
    required: ['title', 'event_date'],
  },
  tasks: {
    table: 'school_tasks',
    fields: ['title', 'description', 'status', 'priority', 'due_date', 'assigned_to'],
    required: ['title'],
  },
  staff: {
    table: 'staff',
    fields: ['full_name', 'role', 'email', 'phone'],
    required: ['full_name', 'role'],
  },
} as const

type ResourceName = keyof typeof resources
type InputRecord = Record<string, unknown>

function isRecord(value: unknown): value is InputRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function errorResponse(res: VercelResponse, error: unknown, resource: string, method: string) {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : ''
  const message = error instanceof Error ? error.message : String(error)
  const operation = method === 'GET'
    ? 'read'
    : method === 'POST'
      ? 'create'
      : method === 'PATCH'
        ? 'update'
        : method === 'DELETE'
          ? 'delete'
          : 'process'

  const inputErrors: Record<string, string> = {
    '22007': 'A date value is invalid. Use YYYY-MM-DD.',
    '22008': 'A date value is outside the supported range.',
    '22P02': 'A value has the wrong format, such as an invalid staff member ID.',
    '23502': 'A required value is missing.',
    '23503': 'The selected staff member does not exist.',
    '23514': 'Task status or priority is not an allowed value.',
  }
  if (inputErrors[code]) {
    return res.status(400).json({ error: inputErrors[code], code })
  }

  const requestId = randomUUID()
  console.error('School API request failed:', { requestId, operation, resource, code, message })
  res.setHeader('X-Request-Id', requestId)

  if (code === '28000') {
    return res.status(500).json({
      error: `The database rejected the connection settings. Confirm TLS is enabled and DATABASE_URL uses the correct Render connection details. Reference: ${requestId}`,
      requestId,
    })
  }
  if (code === '42P01') {
    return res.status(500).json({
      error: `The database table for ${resource} is missing. Confirm database/schema.sql has been run. Reference: ${requestId}`,
      requestId,
    })
  }
  if (code === '28P01') {
    return res.status(500).json({
      error: `The database rejected its configured credentials. Check DATABASE_URL in Vercel. Reference: ${requestId}`,
      requestId,
    })
  }
  if (code.startsWith('08') || ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)) {
    return res.status(503).json({
      error: `Could not connect to the database while trying to ${operation} ${resource}. Check Render availability and DATABASE_URL. Reference: ${requestId}`,
      requestId,
    })
  }
  return res.status(500).json({
    error: `Could not ${operation} ${resource} because of a server or database error. Check Vercel function logs. Reference: ${requestId}`,
    requestId,
  })
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const resource = req.query.resource
  if (typeof resource !== 'string' || !Object.hasOwn(resources, resource)) {
    return res.status(404).json({ error: 'Resource not found.' })
  }
  if (!hasValidSession(req)) {
    return res.status(401).json({ error: 'Authentication required.' })
  }
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: 'DATABASE_URL is not configured.' })
  }

  const config = resources[resource as ResourceName]
  try {
    if (req.method === 'GET') {
      const orderBy = resource === 'events' ? 'event_date ASC' : 'created_at DESC'
      const { rows } = await pool.query(`SELECT * FROM ${config.table} ORDER BY ${orderBy}`)
      return res.status(200).json(rows)
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      if (!isRecord(req.body)) return res.status(400).json({ error: 'A JSON object is required.' })
      const input = req.body
      if (req.method === 'POST') {
        const missing = config.required.filter((field) => !stringValue(input[field]))
        if (missing.length) {
          return res.status(400).json({ error: `Required field${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` })
        }
        const fields = config.fields.filter((field) => input[field] !== undefined)
        const values = fields.map((field) => input[field] === '' ? null : input[field])
        const placeholders = fields.map((_, index) => `$${index + 1}`)
        const { rows } = await pool.query(
          `INSERT INTO ${config.table} (${fields.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
          values,
        )
        return res.status(201).json(rows[0])
      }

      const id = stringValue(input.id)
      if (!id) return res.status(400).json({ error: 'A record id is required.' })
      const fields = config.fields.filter((field) => input[field] !== undefined)
      if (!fields.length) return res.status(400).json({ error: 'At least one field to update is required.' })
      const values = fields.map((field) => input[field] === '' ? null : input[field])
      const assignments = fields.map((field, index) => `${field} = $${index + 1}`)
      values.push(id)
      const { rows } = await pool.query(
        `UPDATE ${config.table} SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
        values,
      )
      if (!rows[0]) return res.status(404).json({ error: 'Record not found.' })
      return res.status(200).json(rows[0])
    }

    if (req.method === 'DELETE') {
      const id = stringValue(req.query.id)
      if (!id) return res.status(400).json({ error: 'A record id is required.' })
      const { rowCount } = await pool.query(`DELETE FROM ${config.table} WHERE id = $1`, [id])
      if (!rowCount) return res.status(404).json({ error: 'Record not found.' })
      return res.status(204).end()
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Method not allowed.' })
  } catch (error) {
    return errorResponse(res, error, resource, req.method ?? 'UNKNOWN')
  }
}
