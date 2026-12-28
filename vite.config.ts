import react from '@vitejs/plugin-react'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import mysql from 'mysql2/promise'
import nodemailer from 'nodemailer'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'
import fs from 'fs'
import path from 'path'

const CUSTOMER_PASS_PREFIX = '3AH@me'
const CUSTOMER_PASS_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
const generatedCustomerPasswords = new Set<string>()

function generateUniqueCustomerPassword(): string {
  let candidate = ''
  do {
    let suffix = ''
    for (let i = 0; i < 6; i++) {
      suffix += CUSTOMER_PASS_CHARSET[crypto.randomInt(0, CUSTOMER_PASS_CHARSET.length)]
    }
    candidate = `${CUSTOMER_PASS_PREFIX}${suffix}`
  } while (generatedCustomerPasswords.has(candidate))
  generatedCustomerPasswords.add(candidate)
  return candidate
}

const mysqlConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '12345678',
  database: process.env.DB_NAME || '3ahome',
  port: Number(process.env.DB_PORT) || 3306,
}

function resolveBackendJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim()
  }
  try {
    const envPath = path.resolve(process.cwd(), '../AAA_Backend/.env')
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8')
      const match = content.match(/^\s*JWT_SECRET\s*=\s*(.+)\s*$/m)
      if (match && match[1]) {
        return match[1].trim().replace(/^["']|["']$/g, '')
      }
    }
  } catch {
    // ignore
  }
  return '3ahome_smart_iot_secret_jwt_key_2026'
}

function signBackendJwt(payload: Record<string, any>, expiresInSec = 30 * 24 * 3600): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const nowSec = Math.floor(Date.now() / 1000)
  const bodyB64 = Buffer.from(
    JSON.stringify({ ...payload, iat: nowSec, exp: nowSec + expiresInSec })
  ).toString('base64url')
  const sig = crypto
    .createHmac('sha256', resolveBackendJwtSecret())
    .update(`${headerB64}.${bodyB64}`)
    .digest('base64url')
  return `${headerB64}.${bodyB64}.${sig}`
}

function mysqlSimuPlugin(): Plugin {
  return {
    name: 'mysql-simu-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next()
        const url = new URL(req.url, 'http://localhost')

        if (url.pathname === '/api/simu') {
          if (req.method === 'POST') {
            let body = ''
            req.on('data', (chunk) => {
              body += chunk
            })
            req.on('end', async () => {
              try {
                const { full_name, email, phone } = JSON.parse(body || '{}')
                if (!full_name || !email || !phone) {
                  res.statusCode = 400
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ error: 'Vui lòng điền đầy đủ thông tin' }))
                  return
                }

                const connection = await mysql.createConnection(mysqlConfig)

                try {
                  // Check existing record with matching full_name, email, phone
                  const [existingRows] = await connection.execute(
                    'SELECT * FROM simu WHERE full_name = ? AND email = ? AND phone = ? LIMIT 1',
                    [full_name.trim(), email.trim(), phone.trim()]
                  )
                  const existingList = existingRows as any[]
                  const existing = existingList[0]

                  if (existing) {
                    // Update count + 1 and timestamp
                    await connection.execute(
                      'UPDATE simu SET count = count + 1, time = NOW() WHERE id = ?',
                      [existing.id]
                    )

                    const [updatedRows] = await connection.execute(
                      'SELECT * FROM simu WHERE id = ?',
                      [existing.id]
                    )
                    const updated = (updatedRows as any[])[0]

                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(
                      JSON.stringify({
                        success: true,
                        isReturning: true,
                        message: 'Chào mừng bạn quay trở lại',
                        record: updated,
                      })
                    )
                  } else {
                    // Insert new record
                    const [insertRes] = await connection.execute(
                      'INSERT INTO simu (time, full_name, email, phone, count) VALUES (NOW(), ?, ?, ?, 1)',
                      [full_name.trim(), email.trim(), phone.trim()]
                    )
                    const insertId = (insertRes as any).insertId

                    const [newRows] = await connection.execute(
                      'SELECT * FROM simu WHERE id = ?',
                      [insertId]
                    )
                    const newRecord = (newRows as any[])[0]

                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(
                      JSON.stringify({
                        success: true,
                        isReturning: false,
                        message: 'Đăng ký phòng mô phỏng thành công',
                        record: newRecord,
                      })
                    )
                  }
                } finally {
                  await connection.end()
                }
              } catch (err: any) {
                console.error('[MySQL Error]:', err)
                res.statusCode = 500
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ error: err.message || 'Lỗi máy chủ MySQL' }))
              }
            })
            return
          }

          if (req.method === 'GET') {
            try {
              const connection = await mysql.createConnection(mysqlConfig)
              try {
                const [rows] = await connection.execute(
                  'SELECT * FROM simu ORDER BY id DESC'
                )
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: true, data: rows }))
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              console.error('[MySQL Error]:', err)
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ error: err.message || 'Lỗi máy chủ MySQL' }))
            }
            return
          }
        }

        if (url.pathname === '/api/login/create' && req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { full_name, room, position, gmail, password, phone, authen, state } = JSON.parse(body || '{}')
              if (!full_name || !gmail || !password) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Vui lòng điền Họ tên, Gmail và Mật khẩu.' }))
                return
              }

              const hashedPassword = await bcrypt.hash(password, 10)
              const connection = await mysql.createConnection(mysqlConfig)
              try {
                const [insertRes] = await connection.execute(
                  'INSERT INTO login (time, full_name, room, position, gmail, password, phone, authen, state) VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?)',
                  [
                    full_name.trim(),
                    room?.trim() || null,
                    position?.trim() || null,
                    gmail.trim(),
                    hashedPassword,
                    phone?.trim() || null,
                    Number(authen) || 2,
                    state || 'active'
                  ]
                )
                const insertId = (insertRes as any).insertId
                const [newRows] = await connection.execute(
                  'SELECT id, time, full_name, room, position, gmail, password, phone, authen, state FROM login WHERE id = ?',
                  [insertId]
                )
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(
                  JSON.stringify({
                    success: true,
                    message: 'Thêm tài khoản thành công',
                    record: (newRows as any[])[0]
                  })
                )
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              console.error('[MySQL Create Login Account Error]:', err)
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(
                JSON.stringify({
                  success: false,
                  message: err.message || 'Lỗi thêm tài khoản vào cơ sở dữ liệu'
                })
              )
            }
          })
          return
        }

        if (url.pathname === '/api/login' && req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { gmail, password } = JSON.parse(body || '{}')
              if (!gmail || !password) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Vui lòng điền đầy đủ Gmail và Mật khẩu.' }))
                return
              }

              const connection = await mysql.createConnection(mysqlConfig)
              try {
                const [rows] = await connection.execute(
                  'SELECT id, time, full_name, room, position, gmail, password, phone, authen, state FROM login WHERE gmail = ? LIMIT 1',
                  [gmail.trim()]
                )
                const list = rows as any[]
                if (list.length === 0) {
                  res.statusCode = 401
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: 'Gmail hoặc Mật khẩu không chính xác.' }))
                  return
                }

                const user = list[0]
                if (user.state && user.state.toLowerCase() === 'inactive') {
                  res.statusCode = 403
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: 'Tài khoản của bạn đang bị khóa.' }))
                  return
                }

                let isMatch = false
                if (user.password && (user.password.startsWith('$2a$') || user.password.startsWith('$2b$'))) {
                  isMatch = await bcrypt.compare(password, user.password)
                } else {
                  isMatch = (password === user.password)
                  if (isMatch) {
                    const upgradedHash = await bcrypt.hash(password, 10)
                    await connection.execute('UPDATE login SET password = ? WHERE id = ?', [upgradedHash, user.id])
                  }
                }

                if (!isMatch) {
                  res.statusCode = 401
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: 'Gmail hoặc Mật khẩu không chính xác.' }))
                  return
                }

                try {
                  await connection.execute('UPDATE login SET last_online = NOW() WHERE id = ?', [user.id])
                  await connection.execute(
                    'INSERT INTO user_activity_logs (login_id, action_type, module, created_at) VALUES (?, "LOGIN", "overview", NOW())',
                    [user.id]
                  )
                } catch {
                  // ignore
                }

                const token = signBackendJwt({
                  id: user.id,
                  email: user.gmail,
                  authen: Number(user.authen),
                  role: 'staff',
                })
                res.setHeader('Set-Cookie', `token=${token}; Path=/; Max-Age=2592000; SameSite=Lax`)
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(
                  JSON.stringify({
                    success: true,
                    message: 'Đăng nhập thành công',
                    role: 'staff',
                    token,
                    user: {
                      id: user.id,
                      full_name: user.full_name,
                      room: user.room,
                      position: user.position,
                      gmail: user.gmail,
                      phone: user.phone,
                      authen: Number(user.authen),
                      state: user.state,
                    },
                  })
                )
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              console.error('[MySQL Login Error]:', err)
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi kết nối máy chủ MySQL' }))
            }
          })
          return
        }

        // API xác thực Google OAuth 2.0 (Google Identity Services)
        if (url.pathname === '/api/auth/google' && req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { accessToken } = JSON.parse(body || '{}')
              if (!accessToken) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Thiếu mã xác thực Google.' }))
                return
              }

              // 1. Lấy thông tin user từ Google UserInfo API
              const googleRes = await fetch(`https://www.googleapis.com/oauth2/v3/userinfo?access_token=${accessToken}`)
              if (!googleRes.ok) {
                res.statusCode = 401
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.' }))
                return
              }
              const googleUser: any = await googleRes.json()
              const email = (googleUser.email || '').trim().toLowerCase()

              if (!email) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Không thể lấy email từ tài khoản Google.' }))
                return
              }

              const connection = await mysql.createConnection(mysqlConfig)
              try {
                // 2. Tra cứu trong bảng login (nhân viên / admin)
                const [staffRows] = await connection.execute(
                  'SELECT id, time, full_name, room, position, gmail, phone, authen, state FROM login WHERE LOWER(gmail) = ? LIMIT 1',
                  [email]
                )
                const staffList = staffRows as any[]
                if (staffList.length > 0) {
                  const user = staffList[0]
                  if (user.state && user.state.toLowerCase() === 'inactive') {
                    res.statusCode = 403
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Tài khoản của bạn đang bị khóa.' }))
                    return
                  }

                  try {
                    await connection.execute('UPDATE login SET last_online = NOW() WHERE id = ?', [user.id])
                  } catch {}

                  const token = signBackendJwt({
                    id: user.id,
                    email: user.gmail,
                    authen: Number(user.authen),
                    role: 'staff',
                  })
                  res.setHeader('Set-Cookie', `token=${token}; Path=/; Max-Age=2592000; SameSite=Lax`)
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(
                    JSON.stringify({
                      success: true,
                      message: 'Đăng nhập Google thành công',
                      role: 'staff',
                      token: token,
                      user: {
                        id: user.id,
                        full_name: user.full_name || googleUser.name,
                        room: user.room,
                        position: user.position,
                        gmail: user.gmail,
                        phone: user.phone,
                        authen: Number(user.authen),
                        state: user.state,
                      },
                    })
                  )
                  return
                }

                // 3. Tra cứu trong bảng locations (khách hàng)
                try {
                  const [locRows] = await connection.execute(
                    'SELECT location_id, location_name, address, customer_name, customer_phone, customer_email, status FROM locations WHERE LOWER(customer_email) = ? LIMIT 1',
                    [email]
                  )
                  const locList = locRows as any[]
                  if (locList.length > 0) {
                    const loc = locList[0]
                    const token = signBackendJwt({
                      id: loc.location_id,
                      email: loc.customer_email,
                      role: 'customer',
                    })
                    res.setHeader('Set-Cookie', `token=${token}; Path=/; Max-Age=2592000; SameSite=Lax`)
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(
                      JSON.stringify({
                        success: true,
                        message: 'Đăng nhập Google thành công',
                        role: 'customer',
                        token: token,
                        user: {
                          id: loc.location_id,
                          full_name: loc.customer_name || googleUser.name,
                          gmail: loc.customer_email,
                          phone: loc.customer_phone,
                          address: loc.address,
                          authen: 0,
                          state: loc.status || 'active',
                        },
                      })
                    )
                    return
                  }
                } catch {}

                // 4. Nếu email chưa có trong hệ thống
                res.statusCode = 403
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(
                  JSON.stringify({
                    success: false,
                    message: `Tài khoản Google (${email}) chưa được đăng ký trong hệ thống. Vui lòng liên hệ Quản trị viên để được cấp quyền truy cập.`,
                  })
                )
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              console.error('[MySQL Google Auth Error]:', err)
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi xác thực Google trên máy chủ' }))
            }
          })
          return
        }

        // API ghi nhận hoạt động (ping & truy cập danh mục)
        if (url.pathname === '/api/track-activity' && req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { loginId, gmail, actionType = 'PING', module = 'overview' } = JSON.parse(body || '{}')
              if (!loginId && !gmail) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Thiếu loginId hoặc gmail' }))
                return
              }
              const connection = await mysql.createConnection(mysqlConfig)
              try {
                let targetId = loginId
                if (!targetId && gmail) {
                  const [rows]: any = await connection.execute('SELECT id FROM login WHERE gmail = ? LIMIT 1', [String(gmail).trim()])
                  if (rows.length > 0) targetId = rows[0].id
                }

                if (targetId) {
                  await connection.execute('UPDATE login SET last_online = NOW() WHERE id = ?', [targetId])
                  await connection.execute(
                    'INSERT INTO user_activity_logs (login_id, action_type, module, created_at) VALUES (?, ?, ?, NOW())',
                    [targetId, actionType, module]
                  )
                }
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: true }))
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message }))
            }
          })
          return
        }

        // API thống kê toàn diện hoạt động nhân sự
        if (url.pathname === '/api/user-stats' && req.method === 'GET') {
          try {
            const connection = await mysql.createConnection(mysqlConfig)
            try {
              await connection.execute(`
                CREATE TABLE IF NOT EXISTS user_activity_logs (
                  id INT AUTO_INCREMENT PRIMARY KEY,
                  login_id INT NOT NULL,
                  action_type VARCHAR(50) NOT NULL,
                  module VARCHAR(50) NOT NULL,
                  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                  INDEX idx_login_act (login_id, action_type, module, created_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
              `)

              const [users]: any = await connection.execute(`
                SELECT id, time, full_name, room, position, gmail, phone, authen, state, last_online,
                       CASE
                         WHEN last_online IS NOT NULL AND TIMESTAMPDIFF(SECOND, last_online, NOW()) <= 300 THEN 1
                         ELSE 0
                       END AS is_online_db
                FROM login
                ORDER BY id ASC
              `)
              const [logs]: any = await connection.execute(
                'SELECT login_id, action_type, module, created_at FROM user_activity_logs ORDER BY created_at DESC'
              )

              const now = new Date()

              const MODULE_KEYS = [
                { key: 'overview', name: 'Tổng quan' },
                { key: 'projects', name: 'Dự án triển khai' },
                { key: 'news', name: 'Tin tức truyền thông' },
                { key: 'supplies', name: 'Vật tư thiết bị' },
                { key: 'customers', name: 'Khách hàng' },
                { key: 'finance', name: 'Tài chính kế toán' },
                { key: 'tasks', name: 'Quản lý công việc' }
              ]

              const stats = users.map((u: any) => {
                const userLogs = logs.filter((l: any) => Number(l.login_id) === Number(u.id))
                const isOnline = Boolean(Number(u.is_online_db) === 1)

                const loginLogs = userLogs.filter((l: any) => l.action_type === 'LOGIN')
                const todayCount = loginLogs.filter((l: any) => new Date(l.created_at).toDateString() === now.toDateString()).length

                const startOfWeek = new Date(now)
                const day = startOfWeek.getDay() || 7
                startOfWeek.setDate(startOfWeek.getDate() - day + 1)
                startOfWeek.setHours(0, 0, 0, 0)
                const weekCount = loginLogs.filter((l: any) => new Date(l.created_at) >= startOfWeek).length

                const monthCount = loginLogs.filter((l: any) => {
                  const d = new Date(l.created_at)
                  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
                }).length

                const yearCount = loginLogs.filter((l: any) => {
                  const d = new Date(l.created_at)
                  return d.getFullYear() === now.getFullYear()
                }).length

                const modulesData: Record<string, any> = {}
                let totalModuleVisits = 0

                MODULE_KEYS.forEach(({ key, name }) => {
                  const modLogs = userLogs.filter((l: any) => l.action_type === 'VISIT_PAGE' && l.module === key)
                  const count = modLogs.length
                  totalModuleVisits += count
                  const timestamps = modLogs.map((l: any) => {
                    const d = new Date(l.created_at)
                    if (!isNaN(d.getTime())) {
                      const hh = String(d.getHours()).padStart(2, '0')
                      const mm = String(d.getMinutes()).padStart(2, '0')
                      const ss = String(d.getSeconds()).padStart(2, '0')
                      const dd = String(d.getDate()).padStart(2, '0')
                      const MM = String(d.getMonth() + 1).padStart(2, '0')
                      const yyyy = d.getFullYear()
                      return `${hh}:${mm}:${ss} ${dd}/${MM}/${yyyy}`
                    }
                    return String(l.created_at)
                  })

                  modulesData[key] = {
                    module_name: name,
                    count,
                    last_visited: timestamps.length > 0 ? timestamps[0] : null,
                    timestamps: timestamps.slice(0, 20)
                  }
                })

                const detailJson = {
                  user_id: u.id,
                  full_name: u.full_name,
                  gmail: u.gmail,
                  room: u.room || 'Chưa cập nhật',
                  position: u.position || 'Nhân viên',
                  role: Number(u.authen) === 1 ? 'Quản trị viên' : 'Nhân sự',
                  is_online: isOnline,
                  last_online: u.last_online ? new Date(u.last_online).toISOString().replace('T', ' ').substring(0, 19) : null,
                  online_statistics: {
                    today: Math.max(todayCount, isOnline ? 1 : 0),
                    this_week: Math.max(weekCount, isOnline ? 1 : 0),
                    this_month: Math.max(monthCount, isOnline ? 1 : 0),
                    this_year: Math.max(yearCount, isOnline ? 1 : 0)
                  },
                  total_module_visits: totalModuleVisits,
                  modules: modulesData
                }

                return {
                  ...u,
                  is_online: isOnline,
                  online_stats: detailJson.online_statistics,
                  modules: modulesData,
                  total_module_visits: totalModuleVisits,
                  raw_json: detailJson
                }
              })

              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({
                success: true,
                data: stats,
                summary: {
                  total_users: users.length,
                  online_now: stats.filter((s: any) => s.is_online).length
                }
              }))
            } finally {
              await connection.end()
            }
          } catch (err: any) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message }))
          }
          return
        }

        if (url.pathname === '/api/login' && req.method === 'GET') {
          try {
            const connection = await mysql.createConnection(mysqlConfig)
            try {
              const [rows] = await connection.execute(
                'SELECT id, time, full_name, room, position, gmail, password, phone, authen, state FROM login ORDER BY id ASC'
              )
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
            } finally {
              await connection.end()
            }
          } catch (err: any) {
            console.error('[MySQL Get Login Accounts Error]:', err)
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi truy vấn danh sách tài khoản' }))
          }
          return
        }

        if (url.pathname === '/api/login/reset-password' && req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const { id, password } = JSON.parse(body || '{}')
              if (!id) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: 'Thiếu ID tài khoản' }))
                return
              }
              const newPassword = password || '3AHome@2026'
              const hashedPassword = await bcrypt.hash(newPassword, 10)
              const connection = await mysql.createConnection(mysqlConfig)
              try {
                await connection.execute('UPDATE login SET password = ? WHERE id = ?', [hashedPassword, id])
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: true, message: `Đã đặt lại mật khẩu về "${newPassword}" thành công!` }))
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi reset mật khẩu' }))
            }
          })
          return
        }

        if (url.pathname.startsWith('/api/login') && (req.method === 'PUT' || (req.method === 'POST' && url.pathname.includes('/update')))) {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', async () => {
            try {
              const id = url.searchParams.get('id') || url.pathname.split('/').filter(Boolean)[2]
              const { full_name, room, position, gmail, password, phone, authen, state } = JSON.parse(body || '{}')
              const connection = await mysql.createConnection(mysqlConfig)
              try {
                if (password && password.trim()) {
                  let hashedPassword = password.trim()
                  if (!hashedPassword.startsWith('$2a$') && !hashedPassword.startsWith('$2b$')) {
                    hashedPassword = await bcrypt.hash(hashedPassword, 10)
                  }
                  await connection.execute(
                    'UPDATE login SET full_name = ?, room = ?, position = ?, gmail = ?, password = ?, phone = ?, authen = ?, state = ? WHERE id = ?',
                    [full_name, room, position, gmail, hashedPassword, phone, authen, state, id]
                  )
                } else {
                  await connection.execute(
                    'UPDATE login SET full_name = ?, room = ?, position = ?, gmail = ?, phone = ?, authen = ?, state = ? WHERE id = ?',
                    [full_name, room, position, gmail, phone, authen, state, id]
                  )
                }
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: true, message: 'Đã cập nhật tài khoản thành công' }))
              } finally {
                await connection.end()
              }
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi cập nhật tài khoản' }))
            }
          })
          return
        }

        if (url.pathname.startsWith('/api/login') && (req.method === 'DELETE' || (req.method === 'POST' && url.pathname.includes('/delete')))) {
          const id = url.searchParams.get('id') || url.pathname.split('/').filter(Boolean)[2]
          try {
            const connection = await mysql.createConnection(mysqlConfig)
            try {
              await connection.execute('DELETE FROM login WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xóa tài khoản thành công' }))
            } finally {
              await connection.end()
            }
          } catch (err: any) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi xóa tài khoản' }))
          }
          return
        }

        if (url.pathname === '/api/visit') {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS site_visits (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                session_id VARCHAR(100) NOT NULL,
                ip_address VARCHAR(100) DEFAULT NULL,
                user_agent TEXT DEFAULT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                last_active DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_session (session_id),
                INDEX idx_created (created_at),
                INDEX idx_active (last_active)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)

            if (req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', async () => {
                try {
                  const { sessionId } = JSON.parse(body || '{}')
                  const cleanSessionId = (sessionId && String(sessionId).trim()) || 'anonymous_session'
                  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || null
                  const userAgent = (req.headers['user-agent'] as string) || null

                  const [existingRows] = await connection.execute(
                    'SELECT id FROM site_visits WHERE session_id = ? AND DATE(created_at) = CURDATE() LIMIT 1',
                    [cleanSessionId]
                  )
                  const existingList = existingRows as any[]
                  if (existingList.length > 0) {
                    await connection.execute('UPDATE site_visits SET last_active = NOW() WHERE id = ?', [existingList[0].id])
                  } else {
                    await connection.execute(
                      'INSERT INTO site_visits (session_id, ip_address, user_agent, created_at, last_active) VALUES (?, ?, ?, NOW(), NOW())',
                      [cleanSessionId, clientIp, userAgent]
                    )
                  }

                  const [statsRows] = await connection.execute(`
                    SELECT
                      (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE last_active >= NOW() - INTERVAL 5 MINUTE) AS online,
                      (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE DATE(created_at) = CURDATE()) AS today,
                      (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())) AS month,
                      (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE YEAR(created_at) = YEAR(CURDATE())) AS year,
                      (SELECT COUNT(DISTINCT session_id) FROM site_visits) AS total,
                      (SELECT COALESCE(SUM(count), 0) FROM simu) AS simu_visits,
                      (SELECT COUNT(*) FROM simu) AS simu_users
                  `)
                  const stats = (statsRows as any[])[0] || {}
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({
                    success: true,
                    stats: {
                      online: Math.max(1, Number(stats.online || 1)),
                      today: Number(stats.today || 1),
                      month: Number(stats.month || 1),
                      year: Number(stats.year || 1),
                      total: Number(stats.total || 1),
                      simu: Number(stats.simu_visits || stats.simu_users || 0),
                      simuUsers: Number(stats.simu_users || 0)
                    }
                  }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi xử lý visit' }))
                } finally {
                  await connection.end()
                }
              })
              return
            } else {
              // GET
              const [statsRows] = await connection.execute(`
                SELECT
                  (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE last_active >= NOW() - INTERVAL 5 MINUTE) AS online,
                  (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE DATE(created_at) = CURDATE()) AS today,
                  (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())) AS month,
                  (SELECT COUNT(DISTINCT session_id) FROM site_visits WHERE YEAR(created_at) = YEAR(CURDATE())) AS year,
                  (SELECT COUNT(DISTINCT session_id) FROM site_visits) AS total,
                  (SELECT COALESCE(SUM(count), 0) FROM simu) AS simu_visits,
                  (SELECT COUNT(*) FROM simu) AS simu_users
              `)
              const stats = (statsRows as any[])[0] || {}
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({
                success: true,
                stats: {
                  online: Math.max(1, Number(stats.online || 1)),
                  today: Number(stats.today || 1),
                  month: Number(stats.month || 1),
                  year: Number(stats.year || 1),
                  total: Number(stats.total || 1),
                  simu: Number(stats.simu_visits || stats.simu_users || 0),
                  simuUsers: Number(stats.simu_users || 0)
                }
              }))
              await connection.end()
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server visit' }))
            return
          }
        }

        if (url.pathname === '/api/consult') {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS consult (
                id INT AUTO_INCREMENT PRIMARY KEY,
                time DATETIME DEFAULT CURRENT_TIMESTAMP,
                full_name VARCHAR(255) NOT NULL,
                email VARCHAR(255) NOT NULL,
                phone VARCHAR(50) NOT NULL,
                type VARCHAR(100) NOT NULL,
                content TEXT DEFAULT NULL,
                status INT NOT NULL DEFAULT 1
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)

            if (req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', async () => {
                try {
                  const { full_name, email, phone, type, content } = JSON.parse(body || '{}')
                  if (!full_name || !email || !phone) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Vui lòng điền đầy đủ thông tin.' }))
                    return
                  }

                  const [result] = await connection.execute(
                    'INSERT INTO consult (time, full_name, email, phone, type, content, status) VALUES (NOW(), ?, ?, ?, ?, ?, 1)',
                    [full_name.trim(), email.trim(), phone.trim(), (type || 'Tư vấn giải pháp').trim(), content ? content.trim() : null]
                  )

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({
                    success: true,
                    message: 'Gửi yêu cầu tư vấn thành công',
                    id: (result as any).insertId
                  }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi lưu thông tin tư vấn' }))
                } finally {
                  await connection.end()
                }
              })
              return
            } else {
              // GET
              const [rows] = await connection.execute('SELECT * FROM consult ORDER BY id DESC')
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
              await connection.end()
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server consult' }))
            return
          }
        }

        // Phục vụ ảnh từ /uploads/, /upload/ và /AAA_Backend/uploads/
        if (
          url.pathname.startsWith('/uploads/') ||
          url.pathname.startsWith('/upload/') ||
          url.pathname.startsWith('/AAA_Backend/uploads/') ||
          url.pathname.startsWith('/AAA_Backend/upload/')
        ) {
          let relPath = url.pathname.replace(/^\/AAA_Backend/, '').slice(1)
          if (relPath.startsWith('upload/')) {
            relPath = 'uploads/' + relPath.slice('upload/'.length)
          }
          const uploadsFile = path.resolve(__dirname, '../AAA_Backend', relPath)
          if (fs.existsSync(uploadsFile)) {
            const ext = path.extname(uploadsFile).toLowerCase()
            const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
            res.setHeader('Content-Type', contentType)
            fs.createReadStream(uploadsFile).pipe(res)
            return
          }
        }

        // API quản lý tin tức: /api/news
        if (url.pathname === '/api/news' || url.pathname.startsWith('/api/news/')) {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS news (
                id INT AUTO_INCREMENT PRIMARY KEY,
                time DATETIME DEFAULT CURRENT_TIMESTAMP,
                topic VARCHAR(100) NOT NULL,
                title VARCHAR(255) NOT NULL,
                content TEXT NOT NULL,
                image VARCHAR(255) DEFAULT NULL,
                author VARCHAR(255) NOT NULL,
                status INT NOT NULL DEFAULT 1
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)

            // 1. GET /api/news
            if (url.pathname === '/api/news' && req.method === 'GET') {
              const [rows] = await connection.execute('SELECT * FROM news ORDER BY id DESC')
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
              await connection.end()
              return
            }

            // 2. POST /api/news
            if (url.pathname === '/api/news' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { topic, title, content, author, imageBase64, imageFileName } = JSON.parse(body || '{}')
                  if (!topic || !title || !content) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Vui lòng điền đủ Chủ đề, Tiêu đề và Nội dung' }))
                    return
                  }

                  let imageDbPath = ''
                  if (imageBase64) {
                    let filename = imageFileName
                    if (!filename) {
                      const now = new Date()
                      const dd = String(now.getDate()).padStart(2, '0')
                      const mm = String(now.getMonth() + 1).padStart(2, '0')
                      const yyyy = now.getFullYear()
                      const codeimg = Math.random().toString(36).substring(2, 8).toUpperCase()
                      filename = `[${dd}-${mm}-${yyyy}][${codeimg}].jpg`
                    }

                    const uploadsDir = path.resolve(__dirname, '../AAA_Backend/uploads/news')
                    if (!fs.existsSync(uploadsDir)) {
                      fs.mkdirSync(uploadsDir, { recursive: true })
                    }
                    const filePath = path.join(uploadsDir, filename)
                    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
                    await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'))
                    imageDbPath = `\\AAA_Backend\\uploads\\news\\${filename}`
                  }

                  const [result]: any = await connection.execute(
                    'INSERT INTO news (time, topic, title, content, image, author, status) VALUES (NOW(), ?, ?, ?, ?, ?, 1)',
                    [topic.trim(), title.trim(), content.trim(), imageDbPath || null, (author || 'Quản trị viên').trim()]
                  )

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Tạo bài đăng thành công', id: result.insertId, image: imageDbPath }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi lưu bài đăng' }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 3. PUT /api/news/:id (Sửa)
            if (url.pathname.startsWith('/api/news/') && req.method === 'PUT') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { topic, title, content, author, status, imageBase64, imageFileName } = JSON.parse(body || '{}')
                  let imageDbPath: string | undefined = undefined
                  if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.startsWith('data:image')) {
                    let filename = imageFileName
                    if (!filename) {
                      const now = new Date()
                      const dd = String(now.getDate()).padStart(2, '0')
                      const mm = String(now.getMonth() + 1).padStart(2, '0')
                      const yyyy = now.getFullYear()
                      const codeimg = Math.random().toString(36).substring(2, 8).toUpperCase()
                      filename = `[${dd}-${mm}-${yyyy}][${codeimg}].jpg`
                    }

                    const uploadsDir = path.resolve(__dirname, '../AAA_Backend/uploads/news')
                    if (!fs.existsSync(uploadsDir)) {
                      fs.mkdirSync(uploadsDir, { recursive: true })
                    }

                    const filePath = path.join(uploadsDir, filename)
                    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
                    await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'))
                    imageDbPath = `\\AAA_Backend\\uploads\\news\\${filename}`
                  }

                  if (imageDbPath !== undefined) {
                    await connection.execute(
                      'UPDATE news SET topic = ?, title = ?, content = ?, author = ?, status = ?, image = ? WHERE id = ?',
                      [(topic || '').trim(), (title || '').trim(), (content || '').trim(), (author || 'Quản trị viên').trim(), Number(status) || 1, imageDbPath, id]
                    )
                  } else {
                    await connection.execute(
                      'UPDATE news SET topic = ?, title = ?, content = ?, author = ?, status = ? WHERE id = ?',
                      [(topic || '').trim(), (title || '').trim(), (content || '').trim(), (author || 'Quản trị viên').trim(), Number(status) || 1, id]
                    )
                  }
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Cập nhật thành công' }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi cập nhật' }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 4. PATCH /api/news/:id/hide (Ẩn bài)
            if (url.pathname.includes('/hide') && (req.method === 'PATCH' || req.method === 'POST')) {
              const parts = url.pathname.split('/')
              const id = parts[3]
              await connection.execute('UPDATE news SET status = 3 WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã ẩn bài viết' }))
              await connection.end()
              return
            }

            // 5. DELETE /api/news/:id (Xoá hàng và file ảnh)
            if (url.pathname.startsWith('/api/news/') && req.method === 'DELETE') {
              const id = url.pathname.split('/')[3]
              const [rows]: any = await connection.execute('SELECT image FROM news WHERE id = ?', [id])
              if (rows && rows.length > 0 && rows[0].image) {
                const imgPath = rows[0].image
                const filename = path.basename(imgPath)
                const physicalPath = path.resolve(__dirname, '../AAA_Backend/uploads/news', filename)
                if (fs.existsSync(physicalPath)) {
                  try {
                    await fs.promises.unlink(physicalPath)
                  } catch {
                    // ignore
                  }
                }
              }
              await connection.execute('DELETE FROM news WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xoá bài viết và hình ảnh' }))
              await connection.end()
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server news' }))
            return
          }
        }

        // API quản lý dự án: /api/projects
        if (url.pathname === '/api/projects' || url.pathname.startsWith('/api/projects/')) {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS project (
                id INT AUTO_INCREMENT PRIMARY KEY,
                time DATETIME DEFAULT CURRENT_TIMESTAMP,
                type VARCHAR(255) NOT NULL,
                title VARCHAR(500) NOT NULL,
                content TEXT NOT NULL,
                place VARCHAR(255) NOT NULL,
                year VARCHAR(50) DEFAULT NULL,
                start VARCHAR(50) DEFAULT NULL,
                image VARCHAR(500) DEFAULT NULL,
                status INT NOT NULL DEFAULT 1
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)

            // 1. GET /api/projects
            if (url.pathname === '/api/projects' && req.method === 'GET') {
              const [rows] = await connection.execute('SELECT * FROM project ORDER BY id DESC')
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
              await connection.end()
              return
            }

            // 2. POST /api/projects
            if (url.pathname === '/api/projects' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { type, title, content, place, start, year, imageBase64, imageFileName } = JSON.parse(body || '{}')
                  if (!type || !title || !content || !place) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Vui lòng điền đầy đủ các thông tin dự án' }))
                    return
                  }

                  const projectYear = (start || year || new Date().getFullYear().toString()).trim()
                  let imageDbPath = ''
                  if (imageBase64) {
                    let filename = imageFileName
                    if (!filename) {
                      const now = new Date()
                      const dd = String(now.getDate()).padStart(2, '0')
                      const mm = String(now.getMonth() + 1).padStart(2, '0')
                      const yy = String(now.getFullYear()).slice(-2)
                      const codeimg = Math.random().toString(36).substring(2, 8).toUpperCase()
                      filename = `proj[${dd}-${mm}-${yy}][${codeimg}].jpg`
                    }

                    const uploadsDir = path.resolve(__dirname, '../AAA_Backend/uploads/project')
                    if (!fs.existsSync(uploadsDir)) {
                      fs.mkdirSync(uploadsDir, { recursive: true })
                    }
                    const filePath = path.join(uploadsDir, filename)
                    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
                    await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'))
                    imageDbPath = `/AAA_Backend/uploads/project/${filename}`
                  }

                  const [result]: any = await connection.execute(
                    'INSERT INTO project (time, type, title, content, place, year, start, image, status) VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, 1)',
                    [
                      type.trim(),
                      title.trim(),
                      content.trim(),
                      place.trim(),
                      projectYear,
                      projectYear,
                      imageDbPath || null
                    ]
                  )

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Tạo dự án thành công', id: result.insertId, image: imageDbPath }))
                  await connection.end()
                } catch (saveErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: saveErr.message || 'Lỗi lưu dự án' }))
                }
              })
              return
            }

            // 3. PUT /api/projects/:id
            if (url.pathname.startsWith('/api/projects/') && req.method === 'PUT') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { type, title, content, place, start, year, status } = JSON.parse(body || '{}')
                  const projectYear = (start || year || '').trim()
                  await connection.execute(
                    'UPDATE project SET type = ?, title = ?, content = ?, place = ?, start = ?, year = ?, status = ? WHERE id = ?',
                    [
                      (type || '').trim(),
                      (title || '').trim(),
                      (content || '').trim(),
                      (place || '').trim(),
                      projectYear,
                      projectYear,
                      Number(status) || 1,
                      id
                    ]
                  )
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Cập nhật dự án thành công' }))
                  await connection.end()
                } catch (updateErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: updateErr.message || 'Lỗi cập nhật dự án' }))
                }
              })
              return
            }

            // 4. PATCH /api/projects/:id/status hoặc /hide
            if (url.pathname.startsWith('/api/projects/') && req.method === 'PATCH') {
              const parts = url.pathname.split('/')
              const id = parts[3]
              const subAction = parts[4]
              if (subAction === 'hide') {
                await connection.execute('UPDATE project SET status = 3 WHERE id = ?', [id])
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: true, message: 'Đã ẩn dự án' }))
                await connection.end()
                return
              }
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { status } = JSON.parse(body || '{}')
                  await connection.execute('UPDATE project SET status = ? WHERE id = ?', [Number(status) || 1, id])
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã cập nhật trạng thái' }))
                  await connection.end()
                } catch (patchErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: patchErr.message }))
                }
              })
              return
            }

            // 5. DELETE /api/projects/:id (Xoá dự án và file ảnh)
            if (url.pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
              const id = url.pathname.split('/')[3]
              const [rows]: any = await connection.execute('SELECT image FROM project WHERE id = ?', [id])
              if (rows && rows.length > 0 && rows[0].image) {
                const imgPath = rows[0].image
                const filename = path.basename(imgPath)
                const physicalPath = path.resolve(__dirname, '../AAA_Backend/uploads/project', filename)
                if (fs.existsSync(physicalPath)) {
                  try {
                    await fs.promises.unlink(physicalPath)
                  } catch {
                    // ignore
                  }
                }
              }
              await connection.execute('DELETE FROM project WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xoá dự án và hình ảnh' }))
              await connection.end()
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server projects' }))
            return
          }
        }

        // API quản lý thiết bị: /api/device
        if (url.pathname === '/api/device' || url.pathname.startsWith('/api/device/')) {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS device (
                id INT AUTO_INCREMENT PRIMARY KEY,
                time DATETIME DEFAULT CURRENT_TIMESTAMP,
                brand VARCHAR(255) NOT NULL,
                name VARCHAR(255) NOT NULL,
                image VARCHAR(500) DEFAULT NULL,
                status INT NOT NULL DEFAULT 1
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)

            // 1. GET /api/device
            if (url.pathname === '/api/device' && req.method === 'GET') {
              const [rows] = await connection.execute('SELECT * FROM device ORDER BY id DESC')
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
              await connection.end()
              return
            }

            // 2. POST /api/device
            if (url.pathname === '/api/device' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', async () => {
                try {
                  const { brand, name, imageBase64, imageFileName } = JSON.parse(body || '{}')
                  if (!brand || !name) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Vui lòng nhập đầy đủ Hãng sản xuất và Tên thiết bị' }))
                    return
                  }

                  let imageDbPath = ''
                  if (imageBase64) {
                    let filename = imageFileName
                    if (!filename) {
                      const now = new Date()
                      const dd = String(now.getDate()).padStart(2, '0')
                      const mm = String(now.getMonth() + 1).padStart(2, '0')
                      const yy = String(now.getFullYear()).slice(-2)
                      const codeimg = Math.random().toString(36).substring(2, 8).toUpperCase()
                      filename = `device[${dd}-${mm}-${yy}][${codeimg}].jpg`
                    }

                    // Lưu vào uploads/device
                    const uploadsDeviceDir = path.resolve(__dirname, '../AAA_Backend/uploads/device')
                    if (!fs.existsSync(uploadsDeviceDir)) {
                      fs.mkdirSync(uploadsDeviceDir, { recursive: true })
                    }
                    const filePath = path.join(uploadsDeviceDir, filename)
                    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
                    await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'))

                    // Đồng thời lưu vào uploads/news để tương thích đường dẫn
                    const uploadsNewsDir = path.resolve(__dirname, '../AAA_Backend/uploads/news')
                    if (!fs.existsSync(uploadsNewsDir)) {
                      fs.mkdirSync(uploadsNewsDir, { recursive: true })
                    }
                    try {
                      await fs.promises.copyFile(filePath, path.join(uploadsNewsDir, filename))
                    } catch {
                      // ignore
                    }

                    imageDbPath = `/AAA_Backend/uploads/device/${filename}`
                  }

                  const [result]: any = await connection.execute(
                    'INSERT INTO device (time, brand, name, image, status) VALUES (NOW(), ?, ?, ?, 1)',
                    [brand.trim(), name.trim(), imageDbPath || null]
                  )

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(
                    JSON.stringify({
                      success: true,
                      message: 'Đăng thiết bị thành công',
                      id: result.insertId,
                      image: imageDbPath,
                    })
                  )
                  await connection.end()
                } catch (postErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: postErr.message }))
                }
              })
              return
            }

            // 3. PUT /api/device/:id (Sửa)
            if (url.pathname.startsWith('/api/device/') && req.method === 'PUT') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', async () => {
                try {
                  const { brand, name, status, imageBase64, imageFileName } = JSON.parse(body || '{}')
                  if (!brand || !name) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Vui lòng nhập đầy đủ Hãng sản xuất và Tên thiết bị' }))
                    return
                  }

                  let imageDbPath = undefined
                  if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.startsWith('data:image')) {
                    const filename = imageFileName || `device[${Date.now()}].jpg`
                    const uploadsDeviceDir = path.resolve(__dirname, '../AAA_Backend/uploads/device')
                    if (!fs.existsSync(uploadsDeviceDir)) {
                      fs.mkdirSync(uploadsDeviceDir, { recursive: true })
                    }
                    const filePath = path.join(uploadsDeviceDir, filename)
                    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')
                    await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'))

                    const uploadsNewsDir = path.resolve(__dirname, '../AAA_Backend/uploads/news')
                    if (!fs.existsSync(uploadsNewsDir)) {
                      fs.mkdirSync(uploadsNewsDir, { recursive: true })
                    }
                    try {
                      await fs.promises.copyFile(filePath, path.join(uploadsNewsDir, filename))
                    } catch {
                      // ignore
                    }

                    imageDbPath = `\\AAA_Backend\\uploads\\news\\${filename}`
                  }

                  if (imageDbPath !== undefined) {
                    await connection.execute(
                      'UPDATE device SET brand = ?, name = ?, status = ?, image = ? WHERE id = ?',
                      [brand.trim(), name.trim(), Number(status) || 1, imageDbPath, id]
                    )
                  } else {
                    await connection.execute(
                      'UPDATE device SET brand = ?, name = ?, status = ? WHERE id = ?',
                      [brand.trim(), name.trim(), Number(status) || 1, id]
                    )
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Cập nhật thiết bị thành công' }))
                  await connection.end()
                } catch (putErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: putErr.message }))
                }
              })
              return
            }

            // 4. PATCH /api/device/:id/hide (Ẩn thiết bị)
            if (url.pathname.match(/\/api\/device\/\d+\/hide/) && req.method === 'PATCH') {
              const id = url.pathname.split('/')[3]
              await connection.execute('UPDATE device SET status = 2 WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã ẩn thiết bị' }))
              await connection.end()
              return
            }

            // 5. PATCH /api/device/:id/status (Đổi trạng thái)
            if (url.pathname.match(/\/api\/device\/\d+\/status/) && req.method === 'PATCH') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', async () => {
                try {
                  const { status } = JSON.parse(body || '{}')
                  await connection.execute('UPDATE device SET status = ? WHERE id = ?', [Number(status) || 1, id])
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã cập nhật trạng thái thiết bị' }))
                  await connection.end()
                } catch (patchErr: any) {
                  await connection.end()
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: patchErr.message }))
                }
              })
              return
            }

            // 6. DELETE /api/device/:id (Xoá thiết bị và file ảnh)
            if (url.pathname.startsWith('/api/device/') && req.method === 'DELETE') {
              const id = url.pathname.split('/')[3]
              const [rows]: any = await connection.execute('SELECT image FROM device WHERE id = ?', [id])
              if (rows && rows.length > 0 && rows[0].image) {
                const imgPath = rows[0].image
                const filename = path.basename(imgPath)
                const deviceFile = path.resolve(__dirname, '../AAA_Backend/uploads/device', filename)
                if (fs.existsSync(deviceFile)) {
                  try {
                    await fs.promises.unlink(deviceFile)
                  } catch {
                    // ignore
                  }
                }
                const newsFile = path.resolve(__dirname, '../AAA_Backend/uploads/news', filename)
                if (fs.existsSync(newsFile)) {
                  try {
                    await fs.promises.unlink(newsFile)
                  } catch {
                    // ignore
                  }
                }
              }
              await connection.execute('DELETE FROM device WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xoá thiết bị và hình ảnh' }))
              await connection.end()
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server device' }))
            return
          }
        }

        // API Quản lý thông tin Dự án Khách hàng & Thiết bị IoT: /api/customer-projects
        if (url.pathname === '/api/customer-projects' || url.pathname.startsWith('/api/customer-projects/')) {
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            // 1. GET /api/customer-projects
            if (url.pathname === '/api/customer-projects' && req.method === 'GET') {
              const [locations]: any = await connection.execute(`
                SELECT 
                  l.location_id AS id,
                  l.location_name AS projectName,
                  l.address,
                  l.customer_name AS customerName,
                  COALESCE(l.customer_phone, 'Chưa có SĐT') AS phone,
                  COALESCE(l.customer_email, 'Chưa có Email') AS email,
                  l.status,
                  DATE_FORMAT(l.created_at, '%Y-%m-%d %H:%i') AS createdAt,
                  g.gateway_id AS gatewayId,
                  COALESCE(g.gateway_sn, 'CHƯA_GÁN') AS gatewaySn,
                  COALESCE(g.ip_address, '192.168.1.250') AS gatewayIp,
                  COALESCE(g.status, 'offline') AS gatewayStatus,
                  g.last_seen AS lastSeen
                FROM locations l
                LEFT JOIN gateways g ON l.location_id = g.location_id
                ORDER BY l.location_id DESC
              `)

              const [allDevices]: any = await connection.execute(`
                SELECT 
                  device_id AS id,
                  gateway_id AS gatewayId,
                  device_code,
                  device_name,
                  COALESCE(floor, 'Khu vực chính') AS location_name,
                  DATE_FORMAT(created_at, '%Y-%m-%d') AS created_at
                FROM devices
                ORDER BY device_id ASC
              `)

              const result = locations.map((loc: any) => {
                const devList = allDevices.filter((d: any) => d.gatewayId === loc.gatewayId)
                return {
                  id: loc.id,
                  projectName: loc.projectName,
                  address: loc.address,
                  phone: loc.phone,
                  email: loc.email,
                  status: loc.status || 'installing',
                  createdAt: loc.createdAt,
                  gateway: {
                    gateway_sn: loc.gatewaySn,
                    ip_address: loc.gatewayIp,
                    status: loc.gatewayStatus
                  },
                  devices: devList.map((d: any) => ({
                    id: d.id,
                    device_code: d.device_code,
                    device_name: d.device_name,
                    location_name: d.location_name,
                    created_at: d.created_at
                  }))
                }
              })

              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: result }))
              await connection.end()
              return
            }

            // 2. POST /api/customer-projects (Tạo dự án mới vào locations -> gateways -> devices)
            if (url.pathname === '/api/customer-projects' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { projectName, address, phone, email, customer_pass, customer_raw_pass, gateway, status, devices } = JSON.parse(body || '{}')
                  const isPreHashed = typeof customer_pass === 'string' && (customer_pass.startsWith('$2a$') || customer_pass.startsWith('$2b$'))
                  let mailPass = ''
                  let hashedPass = ''

                  if (isPreHashed) {
                    hashedPass = customer_pass
                    if (typeof customer_raw_pass === 'string' && customer_raw_pass.trim() && !customer_raw_pass.startsWith('$2a$') && !customer_raw_pass.startsWith('$2b$')) {
                      mailPass = customer_raw_pass.trim()
                      generatedCustomerPasswords.add(mailPass)
                    }
                  } else {
                    const plainPass = (typeof customer_pass === 'string' && customer_pass.trim())
                      ? customer_pass.trim()
                      : (typeof customer_raw_pass === 'string' && customer_raw_pass.trim())
                        ? customer_raw_pass.trim()
                        : generateUniqueCustomerPassword()
                    mailPass = plainPass
                    generatedCustomerPasswords.add(plainPass)
                    try {
                      hashedPass = bcrypt.hashSync(plainPass, 10)
                    } catch {
                      hashedPass = plainPass
                    }
                  }
                  const [locResult]: any = await connection.execute(`
                    INSERT INTO locations (location_name, address, customer_phone, customer_email, customer_pass, status)
                    VALUES (?, ?, ?, ?, ?, ?)
                  `, [projectName, address, phone, email || null, hashedPass, status || 'installing'])
                  const locationId = locResult.insertId

                  let gatewayId = null
                  if (gateway && gateway.gateway_sn) {
                    const [existingGws]: any = await connection.execute('SELECT gateway_id FROM gateways WHERE gateway_sn = ?', [gateway.gateway_sn.toUpperCase()])
                    if (existingGws.length > 0) {
                      gatewayId = existingGws[0].gateway_id
                      await connection.execute('UPDATE gateways SET location_id = ?, ip_address = ?, status = ? WHERE gateway_id = ?', 
                        [locationId, gateway.ip_address || '192.168.1.250', gateway.status || 'online', gatewayId])
                    } else {
                      const [gwResult]: any = await connection.execute(`
                        INSERT INTO gateways (location_id, gateway_sn, ip_address, status)
                        VALUES (?, ?, ?, ?)
                      `, [locationId, gateway.gateway_sn.toUpperCase(), gateway.ip_address || '192.168.1.250', gateway.status || 'online'])
                      gatewayId = gwResult.insertId
                    }
                  }

                  if (gatewayId && Array.isArray(devices) && devices.length > 0) {
                    for (const dev of devices) {
                      const formattedCode = dev.device_code.toUpperCase()
                      const [devRes]: any = await connection.execute(`
                        INSERT INTO devices (gateway_id, device_code, device_name, floor)
                        VALUES (?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE device_name = VALUES(device_name), floor = VALUES(floor)
                      `, [gatewayId, formattedCode, dev.device_name, dev.location_name || dev.floor || 'Khu vực chính'])
                      let createdDevId = Number(devRes?.insertId || 0)
                      if (!createdDevId) {
                        const [lookupDev]: any = await connection.execute(
                          'SELECT device_id FROM devices WHERE device_code = ? LIMIT 1',
                          [formattedCode]
                        )
                        if (lookupDev && lookupDev.length > 0) {
                          createdDevId = Number(lookupDev[0].device_id)
                        }
                      }
                      if (createdDevId > 0) {
                        try {
                          const [existingTele]: any = await connection.execute(
                            'SELECT id FROM telemetry_data WHERE device_id = ? LIMIT 1',
                            [createdDevId]
                          )
                          if (!existingTele || existingTele.length === 0) {
                            await connection.execute(
                              'INSERT INTO telemetry_data (device_id, `show`, meter, control, setup, timer, recorded_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
                              [createdDevId, '{}', null, null, null, null]
                            )
                          }
                        } catch {
                          // ignore init telemetry error
                        }
                      }
                    }
                    await connection.execute(`
                      UPDATE storage s
                      SET 
                        s.quantity_out = (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code))),
                        s.quantity_remain = GREATEST(0, s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))),
                        s.status = CASE 
                          WHEN (s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))) > 0 THEN '1' 
                          ELSE '2' 
                        END
                    `)
                  }

                  // Gửi email thông tin tài khoản đăng nhập cho khách hàng
                  if (email && typeof email === 'string' && email.includes('@') && email !== 'Chưa cập nhật' && mailPass) {
                    try {
                      const transporter = nodemailer.createTransport({
                        host: 'smtp.gmail.com',
                        port: 465,
                        secure: true,
                        auth: {
                          user: '3ahomeadmin@gmail.com',
                          pass: 'mtvngkqxvzyvjjhl'
                        }
                      })
                      await transporter.sendMail({
                        from: '"3AHOME Vietnam" <3ahomeadmin@gmail.com>',
                        to: email.trim(),
                        subject: `[3AHOME] Thông tin tài khoản truy cập dự án: ${projectName || 'Hệ thống Smart IoT'}`,
                        html: `
                          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                            <div style="background: #1D58BB; padding: 22px 20px; color: #ffffff; text-align: center;">
                              <h2 style="margin: 0; font-size: 20px;">3AHOME VIỆT NAM</h2>
                              <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Hệ thống BMS &amp; Giải pháp Điều khiển Thông minh Smart IoT</p>
                            </div>
                            <div style="padding: 24px; color: #1e293b;">
                              <h3 style="color: #1D58BB; margin-top: 0; font-size: 17px;">Thông tin tài khoản đăng nhập</h3>
                              <p style="font-size: 14.5px; line-height: 1.6;">Hệ thống 3AHOME vừa khởi tạo thành công thông tin dự án <strong>${projectName || ''}</strong>. Dưới đây là thông tin tài khoản đăng nhập của Quý khách:</p>
                              <div style="background: #f1f5f9; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #e2e8f0;">
                                <p style="margin: 8px 0; font-size: 14.5px;"><strong>Tài khoản đăng nhập:</strong> <span style="color: #1D58BB; font-weight: bold;">${email.trim()}</span></p>
                                <p style="margin: 8px 0; font-size: 14.5px;"><strong>Mật khẩu mặc định:</strong> <span style="color: #ea580c; font-weight: bold; font-family: monospace; font-size: 16px; letter-spacing: 1px;">${mailPass}</span></p>
                              </div>
                              <p style="font-size: 13px; color: #64748b; line-height: 1.5;">* Quý khách có thể sử dụng tài khoản này để đăng nhập vào Web Portal hoặc Ứng dụng di động 3AHOME.<br/>* Sau khi đăng nhập lần đầu, Quý khách nên tiến hành đổi mật khẩu để bảo đảm an toàn.</p>
                              <div style="text-align: center; margin-top: 22px;">
                                <a href="https://3ahome.vn" style="background: #1D58BB; color: #ffffff; text-decoration: none; padding: 11px 24px; border-radius: 8px; font-weight: 600; font-size: 13.5px; display: inline-block;">Đăng nhập vào Hệ thống 3AHOME</a>
                              </div>
                            </div>
                            <div style="background-color: #f1f5f9; padding: 16px 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
                              Email này được gửi tự động từ hệ thống quản trị 3AHOME Vietnam.<br/>
                              Hỗ trợ kỹ thuật: 3ahomeadmin@gmail.com | Website: https://3ahome.vn
                            </div>
                          </div>
                        `
                      })
                      console.log('✅ [Vite Dev] Đã gửi email tài khoản tới:', email.trim())
                    } catch (mErr) {
                      console.warn('⚠️ [Vite Dev] Lỗi khi gửi email qua Gmail SMTP:', mErr)
                    }
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã tạo dự án thành công vào database', locationId, generated_pass: mailPass || undefined }))
                } catch (createErr: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: createErr.message }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 2.2. POST /api/customer-projects/:id/reset-password (Cấp lại mật khẩu ngẫu nhiên mới)
            if (url.pathname.match(/^\/api\/customer-projects\/\d+\/reset-password$/) && req.method === 'POST') {
              const id = url.pathname.split('/')[3]
              try {
                const [rows]: any = await connection.execute(
                  'SELECT location_id, location_name, customer_email FROM locations WHERE location_id = ? LIMIT 1',
                  [id]
                )
                if (!rows || rows.length === 0) {
                  res.statusCode = 404
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: 'Không tìm thấy dự án khách hàng.' }))
                  return
                }
                const loc = rows[0]
                const newRawPass = generateUniqueCustomerPassword()
                const hashedPass = bcrypt.hashSync(newRawPass, 10)
                await connection.execute(
                  'UPDATE locations SET customer_pass = ? WHERE location_id = ?',
                  [hashedPass, loc.location_id]
                )

                const customerEmail = (loc.customer_email || '').trim()
                const hasValidEmail = Boolean(customerEmail && customerEmail.includes('@') && customerEmail !== 'Chưa cập nhật')

                if (hasValidEmail) {
                  try {
                    const transporter = nodemailer.createTransport({
                      host: 'smtp.gmail.com',
                      port: 465,
                      secure: true,
                      auth: {
                        user: '3ahomeadmin@gmail.com',
                        pass: 'mtvngkqxvzyvjjhl'
                      }
                    })
                    await transporter.sendMail({
                      from: '"3AHOME Vietnam" <3ahomeadmin@gmail.com>',
                      to: customerEmail,
                      subject: `[3AHOME] Cấp lại mật khẩu truy cập dự án: ${loc.location_name || 'Hệ thống Smart IoT'}`,
                      html: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                          <div style="background: #1D58BB; padding: 22px 20px; color: #ffffff; text-align: center;">
                            <h2 style="margin: 0; font-size: 20px;">3AHOME VIỆT NAM</h2>
                            <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Hệ thống BMS &amp; Giải pháp Điều khiển Thông minh Smart IoT</p>
                          </div>
                          <div style="padding: 24px; color: #1e293b;">
                            <h3 style="color: #1D58BB; margin-top: 0; font-size: 17px;">Cấp lại mật khẩu truy cập</h3>
                            <p style="font-size: 14.5px; line-height: 1.6;">Quản trị viên hệ thống 3AHOME vừa cấp lại mật khẩu mới cho dự án <strong>${loc.location_name || ''}</strong>. Mật khẩu cũ đã được vô hiệu hoá:</p>
                            <div style="background: #f1f5f9; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #e2e8f0;">
                              <p style="margin: 8px 0; font-size: 14.5px;"><strong>Tài khoản đăng nhập:</strong> <span style="color: #1D58BB; font-weight: bold;">${customerEmail}</span></p>
                              <p style="margin: 8px 0; font-size: 14.5px;"><strong>Mật khẩu mới:</strong> <span style="color: #ea580c; font-weight: bold; font-family: monospace; font-size: 16px; letter-spacing: 1px;">${newRawPass}</span></p>
                            </div>
                            <p style="font-size: 13px; color: #64748b; line-height: 1.5;">* Quý khách có thể sử dụng mật khẩu mới này để đăng nhập vào Web Portal hoặc Ứng dụng di động 3AHOME.<br/>* Sau khi đăng nhập, Quý khách nên đổi sang mật khẩu cá nhân để đảm bảo an toàn.</p>
                            <div style="text-align: center; margin-top: 22px;">
                              <a href="https://3ahome.vn" style="background: #1D58BB; color: #ffffff; text-decoration: none; padding: 11px 24px; border-radius: 8px; font-weight: 600; font-size: 13.5px; display: inline-block;">Đăng nhập vào Hệ thống 3AHOME</a>
                            </div>
                          </div>
                          <div style="background-color: #f1f5f9; padding: 16px 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
                            Email này được gửi tự động từ hệ thống quản trị 3AHOME Vietnam.<br/>
                            Hỗ trợ kỹ thuật: 3ahomeadmin@gmail.com | Website: https://3ahome.vn
                          </div>
                        </div>
                      `
                    })
                    console.log('✅ [Vite Dev] Đã gửi email cấp lại mật khẩu tới:', customerEmail)
                  } catch (mErr) {
                    console.warn('⚠️ [Vite Dev] Lỗi khi gửi email cấp lại mật khẩu:', mErr)
                  }
                }

                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({
                  success: true,
                  message: 'Đã cấp lại mật khẩu mới thành công!',
                  generated_pass: newRawPass,
                  emailSent: hasValidEmail,
                  email: hasValidEmail ? customerEmail : 'Chưa cập nhật',
                  projectName: loc.location_name || ''
                }))
              } catch (resetErr: any) {
                res.statusCode = 500
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
                res.end(JSON.stringify({ success: false, message: resetErr.message }))
              } finally {
                await connection.end()
              }
              return
            }

            // 3. PUT /api/customer-projects/:id
            if (url.pathname.startsWith('/api/customer-projects/') && req.method === 'PUT') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { projectName, address, phone, email, gateway, status } = JSON.parse(body || '{}')
                  await connection.execute(`
                    UPDATE locations 
                    SET location_name = ?, address = ?, customer_phone = ?, customer_email = ?, status = ?
                    WHERE location_id = ?
                  `, [projectName, address, phone, email, status, id])

                  if (gateway && gateway.gateway_sn) {
                    await connection.execute(`
                      UPDATE gateways 
                      SET gateway_sn = ?, ip_address = ?, status = ?
                      WHERE location_id = ?
                    `, [gateway.gateway_sn.toUpperCase(), gateway.ip_address, gateway.status, id])
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã cập nhật dự án thành công' }))
                } catch (updateErr: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: updateErr.message }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 4. DELETE /api/customer-projects/:id (Xóa locations + tất cả gateways cùng location_id + tất cả devices cùng gateway_id)
            if (url.pathname.startsWith('/api/customer-projects/') && req.method === 'DELETE') {
              const id = url.pathname.split('/')[3]
              const [gws]: any = await connection.execute(
                'SELECT gateway_id FROM gateways WHERE location_id = ?',
                [id]
              )
              const gwIds: number[] = Array.isArray(gws)
                ? gws.map((g: any) => Number(g.gateway_id)).filter((n: number) => !Number.isNaN(n))
                : []
              if (gwIds.length > 0) {
                const placeholders = gwIds.map(() => '?').join(',')
                await connection.execute(
                  `DELETE FROM devices WHERE gateway_id IN (${placeholders})`,
                  gwIds
                )
                await connection.execute('DELETE FROM gateways WHERE location_id = ?', [id])
              }
              await connection.execute('DELETE FROM locations WHERE location_id = ?', [id])
              try {
                await connection.execute(`
                  UPDATE storage s
                  SET 
                    s.quantity_out = (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code))),
                    s.quantity_remain = GREATEST(0, s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))),
                    s.status = CASE 
                      WHEN (s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))) > 0 THEN '1' 
                      ELSE '2' 
                    END
                `)
              } catch {
                // ignore if storage table not yet initialized
              }
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xóa toàn bộ dự án, Gateway và Devices liên quan khỏi database thành công' }))
              await connection.end()
              return
            }

            // 5. POST /api/customer-projects/:id/devices
            if (url.pathname.endsWith('/devices') && req.method === 'POST') {
              const parts = url.pathname.split('/')
              const id = parts[3]
              let body = ''
              req.on('data', (chunk) => { body += chunk })
              req.on('end', async () => {
                try {
                  const { device_code, device_name, floor, location_name } = JSON.parse(body || '{}')
                  const [gws]: any = await connection.execute('SELECT gateway_id FROM gateways WHERE location_id = ?', [id])
                  if (gws.length === 0) {
                    res.statusCode = 404
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ success: false, message: 'Không tìm thấy Gateway của dự án này' }))
                    return
                  }
                  const gatewayId = gws[0].gateway_id
                  const [result]: any = await connection.execute(`
                    INSERT INTO devices (gateway_id, device_code, device_name, floor)
                    VALUES (?, ?, ?, ?)
                  `, [gatewayId, device_code.toUpperCase(), device_name, floor || location_name || 'Khu vực chính'])

                  const createdDevId = Number(result?.insertId || 0)
                  if (createdDevId > 0) {
                    try {
                      const [existingTele]: any = await connection.execute(
                        'SELECT id FROM telemetry_data WHERE device_id = ? LIMIT 1',
                        [createdDevId]
                      )
                      if (!existingTele || existingTele.length === 0) {
                        await connection.execute(
                          'INSERT INTO telemetry_data (device_id, `show`, meter, control, setup, timer, recorded_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
                          [createdDevId, '{}', null, null, null, null]
                        )
                      }
                    } catch {
                      // ignore init telemetry error
                    }
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã thêm thiết bị vào database', deviceId: result.insertId }))
                } catch (devErr: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: devErr.message }))
                } finally {
                  await connection.end()
                }
              })
              return
            }
          } catch (err: any) {
            await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server customer-projects' }))
            return
          }
        }

        // DELETE /api/customer-devices/:deviceId
        if (url.pathname.startsWith('/api/customer-devices/') && req.method === 'DELETE') {
          const deviceId = url.pathname.split('/')[3]
          const connection = await mysql.createConnection(mysqlConfig)
          try {
            await connection.execute('DELETE FROM devices WHERE device_id = ?', [deviceId])
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: true, message: 'Đã xóa thiết bị thành công' }))
          } catch (err: any) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message }))
          } finally {
            await connection.end()
          }
          return
        }

        // API Quản lý Vật tư Kho: /api/storage
        if (url.pathname === '/api/storage' || url.pathname.startsWith('/api/storage/')) {
          let connection: any
          try {
            connection = await mysql.createConnection(mysqlConfig)
            await connection.execute(`
              CREATE TABLE IF NOT EXISTS storage (
                id INT AUTO_INCREMENT PRIMARY KEY,
                device_code VARCHAR(100) NOT NULL,
                name VARCHAR(255) NOT NULL,
                quantity INT NOT NULL DEFAULT 1,
                quantity_out INT DEFAULT 0,
                quantity_remain INT DEFAULT 0,
                time DATETIME DEFAULT CURRENT_TIMESTAMP,
                time_in DATETIME NULL,
                time_out DATETIME NULL,
                status VARCHAR(50) DEFAULT '1'
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `)
            try {
              const [cols]: any = await connection.execute('SHOW COLUMNS FROM storage')
              const colNames = cols.map((c: any) => c.Field)
              if (colNames.includes('type')) {
                await connection.execute('ALTER TABLE storage DROP COLUMN `type`')
              }
              if (colNames.includes('unit')) {
                await connection.execute('ALTER TABLE storage DROP COLUMN `unit`')
              }
              if (colNames.includes('time-in')) {
                await connection.execute('ALTER TABLE storage CHANGE COLUMN `time-in` time_in DATETIME NULL')
              } else if (!colNames.includes('time_in')) {
                await connection.execute('ALTER TABLE storage ADD COLUMN time_in DATETIME NULL')
              }
              if (colNames.includes('time-out')) {
                await connection.execute('ALTER TABLE storage CHANGE COLUMN `time-out` time_out DATETIME NULL')
              } else if (!colNames.includes('time_out')) {
                await connection.execute('ALTER TABLE storage ADD COLUMN time_out DATETIME NULL')
              }
              if (colNames.includes('quantity-out')) {
                await connection.execute('ALTER TABLE storage CHANGE COLUMN `quantity-out` quantity_out INT DEFAULT 0')
              } else if (!colNames.includes('quantity_out')) {
                await connection.execute('ALTER TABLE storage ADD COLUMN quantity_out INT DEFAULT 0')
              }
              if (colNames.includes('quantity-remain')) {
                await connection.execute('ALTER TABLE storage CHANGE COLUMN `quantity-remain` quantity_remain INT DEFAULT 0')
              } else if (!colNames.includes('quantity_remain')) {
                await connection.execute('ALTER TABLE storage ADD COLUMN quantity_remain INT DEFAULT 0')
              }
              if (colNames.includes('price')) {
                await connection.execute('ALTER TABLE storage DROP COLUMN `price`')
              }
              if (colNames.includes('total')) {
                await connection.execute('ALTER TABLE storage DROP COLUMN `total`')
              }
              if (colNames.includes('invoice')) {
                await connection.execute('ALTER TABLE storage DROP COLUMN `invoice`')
              }
            } catch (migrErr: any) {
              // Ignore
            }

            // 1. GET /api/storage
            if (url.pathname === '/api/storage' && req.method === 'GET') {
              await connection.execute(`
                UPDATE storage s
                SET 
                  s.quantity_out = (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code))),
                  s.quantity_remain = GREATEST(0, s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))),
                  s.status = CASE 
                    WHEN (s.quantity - (SELECT COUNT(*) FROM devices d WHERE UPPER(TRIM(d.device_code)) = UPPER(TRIM(s.device_code)))) > 0 THEN '1' 
                    ELSE '2' 
                  END
              `)
              const [rows] = await connection.execute('SELECT *, time_in AS `time-in`, time_out AS `time-out`, quantity_out AS `quantity-out`, quantity_remain AS `quantity-remain` FROM storage ORDER BY id DESC')
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, data: rows }))
              await connection.end()
              return
            }

            // 2. POST /api/storage
            if (url.pathname === '/api/storage' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk: any) => { body += chunk })
              req.on('end', async () => {
                try {
                  const reqBody = JSON.parse(body || '{}')
                  const { device_code, name, quantity, time } = reqBody
                  const devCode = (device_code || '').trim().toUpperCase()
                  const [devCountRows]: any = await connection.execute(
                    'SELECT COUNT(*) AS cnt FROM devices WHERE UPPER(TRIM(device_code)) = ?',
                    [devCode]
                  )
                  const qtyOut = Number(devCountRows[0]?.cnt || 0)
                  const qty = Number(quantity) || 1
                  const qtyRemain = Math.max(0, qty - qtyOut)
                  const statusVal = qtyRemain > 0 ? '1' : '2'

                  const rawTimeIn = reqBody.time_in || reqBody['time-in'] || time || null
                  const rawTimeOut = reqBody.time_out || reqBody['time-out'] || null
                  const parsedTimeIn = rawTimeIn ? new Date(rawTimeIn) : new Date()
                  const parsedTimeOut = rawTimeOut ? new Date(rawTimeOut) : null

                  const [result]: any = await connection.execute(`
                    INSERT INTO storage (device_code, name, quantity, quantity_out, quantity_remain, time, time_in, time_out, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                  `, [
                    devCode,
                    (name || '').trim(),
                    qty,
                    qtyOut,
                    qtyRemain,
                    parsedTimeIn,
                    parsedTimeIn,
                    parsedTimeOut,
                    statusVal
                  ])

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã thêm vật tư thành công', id: result.insertId }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 3. PUT /api/storage/:id
            if (url.pathname.startsWith('/api/storage/') && req.method === 'PUT') {
              const id = url.pathname.split('/')[3]
              let body = ''
              req.on('data', (chunk: any) => { body += chunk })
              req.on('end', async () => {
                try {
                  const reqBody = JSON.parse(body || '{}')
                  const { device_code, name, quantity } = reqBody
                  const devCode = (device_code || '').trim().toUpperCase()
                  const [devCountRows]: any = await connection.execute(
                    'SELECT COUNT(*) AS cnt FROM devices WHERE UPPER(TRIM(device_code)) = ?',
                    [devCode]
                  )
                  const qtyOut = Number(devCountRows[0]?.cnt || 0)
                  const qty = Number(quantity) || 1
                  const qtyRemain = Math.max(0, qty - qtyOut)
                  const statusVal = qtyRemain > 0 ? '1' : '2'

                  const rawTimeIn = reqBody.time_in !== undefined ? reqBody.time_in : reqBody['time-in']
                  const rawTimeOut = reqBody.time_out !== undefined ? reqBody.time_out : reqBody['time-out']
                  const parsedTimeIn = rawTimeIn ? new Date(rawTimeIn) : null
                  const parsedTimeOut = rawTimeOut ? new Date(rawTimeOut) : null

                  await connection.execute(`
                    UPDATE storage SET
                      device_code = ?,
                      name = ?,
                      quantity = ?,
                      quantity_out = ?,
                      quantity_remain = ?,
                      status = ?,
                      time_in = ?,
                      time_out = ?
                    WHERE id = ?
                  `, [
                    devCode,
                    (name || '').trim(),
                    qty,
                    qtyOut,
                    qtyRemain,
                    statusVal,
                    parsedTimeIn,
                    parsedTimeOut,
                    id
                  ])

                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: true, message: 'Đã cập nhật thông tin vật tư thành công' }))
                } catch (err: any) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(JSON.stringify({ success: false, message: err.message }))
                } finally {
                  await connection.end()
                }
              })
              return
            }

            // 4. DELETE /api/storage/:id
            if (url.pathname.startsWith('/api/storage/') && req.method === 'DELETE') {
              const id = url.pathname.split('/')[3]
              await connection.execute('DELETE FROM storage WHERE id = ?', [id])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã xóa vật tư khỏi cơ sở dữ liệu' }))
              await connection.end()
              return
            }
          } catch (err: any) {
            if (connection) await connection.end()
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message || 'Lỗi server storage' }))
            return
          }
        }

        // API /api/telemetry-data (Số liệu vận hành thiết bị IoT)
        if (url.pathname === '/api/telemetry-data' && req.method === 'GET') {
          let connection: mysql.Connection | null = null
          try {
            connection = await mysql.createConnection(mysqlConfig)
            const project_name = url.searchParams.get('project_name')
            const location_id = url.searchParams.get('location_id')
            const device_ids = url.searchParams.get('device_ids')
            const device_code = url.searchParams.get('device_code')
            const gateway_sn = url.searchParams.get('gateway_sn')
            const search = url.searchParams.get('search')
            const order = url.searchParams.get('order') || 'DESC'
            const limit = url.searchParams.get('limit') || '500'

            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN meter TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN control TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN setup TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN timer TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN device_groups TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN units TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data ADD COLUMN feedback TEXT DEFAULT NULL')
            } catch {}
            try {
              await connection.execute('ALTER TABLE telemetry_data DROP COLUMN note')
            } catch {}

            let sql = `
              SELECT 
                t.id,
                t.device_id,
                d.device_code,
                d.device_name,
                d.floor,
                g.gateway_id,
                g.gateway_sn,
                g.ip_address AS gateway_ip,
                COALESCE(g.status, 'offline') AS gateway_status,
                l.location_id,
                COALESCE(l.location_name, 'Dự án nội bộ') AS project_name,
                l.address AS project_address,
                t.\`show\`,
                t.meter,
                t.control,
                t.setup,
                t.timer,
                t.device_groups,
                t.units,
                t.feedback,
                DATE_FORMAT(t.recorded_at, '%Y-%m-%d %H:%i:%s') AS recorded_at,
                DATE_FORMAT(t.recorded_at, '%H:%i %d/%m') AS time_label
              FROM telemetry_data t
              JOIN devices d ON t.device_id = d.device_id
              LEFT JOIN gateways g ON d.gateway_id = g.gateway_id
              LEFT JOIN locations l ON g.location_id = l.location_id
              WHERE 1=1
            `
            const params: any[] = []
            if (project_name && project_name !== 'all') {
              sql += ' AND l.location_name = ?'
              params.push(String(project_name))
            }
            if (location_id && location_id !== 'all') {
              sql += ' AND l.location_id = ?'
              params.push(Number(location_id))
            }
            if (device_code) {
              sql += ' AND d.device_code = ?'
              params.push(String(device_code).toUpperCase())
            }
            if (gateway_sn) {
              sql += ' AND g.gateway_sn = ?'
              params.push(String(gateway_sn))
            }
            if (search) {
              sql += ' AND (d.device_code LIKE ? OR d.device_name LIKE ? OR l.location_name LIKE ?)'
              const sTerm = `%${search}%`
              params.push(sTerm, sTerm, sTerm)
            }
            if (device_ids) {
              const idList = String(device_ids).split(',').map(s => Number(s.trim())).filter(n => !isNaN(n))
              if (idList.length > 0) {
                sql += ` AND t.device_id IN (${idList.map(() => '?').join(',')})`
                params.push(...idList)
              }
            }
            const sortDir = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'
            const limitNum = Math.min(Number(limit) || 500, 2000)
            sql += ` ORDER BY t.recorded_at ${sortDir} LIMIT ${limitNum}`

            const [rows] = await connection.execute(sql, params)
            const list = rows as any[]
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: true, count: list.length, data: list }))
          } catch {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: true, count: 0, data: [] }))
          } finally {
            if (connection) await connection.end()
          }
          return
        }

        // PUT /api/telemetry-data/:deviceId/note (Cập nhật cột note bảng telemetry_data)
        if (url.pathname.match(/^\/api\/telemetry-data\/\d+\/note$/) && (req.method === 'PUT' || req.method === 'POST')) {
          const deviceId = Number(url.pathname.split('/')[3])
          let body = ''
          req.on('data', (chunk) => { body += chunk })
          req.on('end', async () => {
            let connection: mysql.Connection | null = null
            try {
              const { note } = JSON.parse(body || '{}')
              connection = await mysql.createConnection(mysqlConfig)
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN note TEXT DEFAULT NULL')
              } catch {
                // Cột đã tồn tại
              }
              await connection.execute('UPDATE telemetry_data SET note = ? WHERE device_id = ?', [
                note !== undefined && note !== null ? String(note) : null,
                deviceId
              ])
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã lưu ghi chú thành công', device_id: deviceId, note }))
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message }))
            } finally {
              if (connection) await connection.end()
            }
          })
          return
        }

        // PUT /api/telemetry-data/:deviceId/meter-control (Cập nhật cột meter và control bảng telemetry_data)
        if (url.pathname.match(/^\/api\/telemetry-data\/\d+\/meter-control$/) && (req.method === 'PUT' || req.method === 'POST')) {
          const deviceId = Number(url.pathname.split('/')[3])
          let body = ''
          req.on('data', (chunk) => { body += chunk })
          req.on('end', async () => {
            let connection: mysql.Connection | null = null
            try {
              const { meter, control, setup, timer, device_groups, units, feedback, remove_channels, device_ids } = JSON.parse(body || '{}')
              connection = await mysql.createConnection(mysqlConfig)
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN meter TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN control TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN setup TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN timer TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN device_groups TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN units TEXT DEFAULT NULL')
              } catch {}
              try {
                await connection.execute('ALTER TABLE telemetry_data ADD COLUMN feedback TEXT DEFAULT NULL')
              } catch {}
              const targetIds: number[] = Array.isArray(device_ids) && device_ids.length > 0
                ? device_ids.map((id: any) => Number(id)).filter((n: number) => !Number.isNaN(n) && n > 0)
                : [deviceId].filter((n) => !Number.isNaN(n) && n > 0)
              const setClauses: string[] = []
              const values: any[] = []
              if (meter !== undefined) {
                setClauses.push('meter = ?')
                values.push(meter !== null && String(meter).trim() !== '' ? String(meter).trim() : null)
              }
              if (control !== undefined) {
                setClauses.push('control = ?')
                values.push(control !== null && String(control).trim() !== '' ? String(control).trim() : null)
              }
              if (setup !== undefined) {
                setClauses.push('setup = ?')
                values.push(setup !== null && String(setup).trim() !== '' ? String(setup).trim() : null)
              }
              if (timer !== undefined) {
                setClauses.push('timer = ?')
                values.push(timer !== null && String(timer).trim() !== '' ? String(timer).trim() : null)
              }
              if (device_groups !== undefined) {
                setClauses.push('device_groups = ?')
                values.push(device_groups !== null && String(device_groups).trim() !== '' ? String(device_groups).trim() : null)
              }
              if (units !== undefined) {
                setClauses.push('units = ?')
                values.push(units !== null && String(units).trim() !== '' ? String(units).trim() : null)
              }
              if (feedback !== undefined) {
                setClauses.push('feedback = ?')
                values.push(feedback !== null && String(feedback).trim() !== '' ? String(feedback).trim() : null)
              }
              if (setClauses.length > 0 && targetIds.length > 0) {
                for (const tid of targetIds) {
                  const [existingTele]: any = await connection.execute(
                    'SELECT id FROM telemetry_data WHERE device_id = ? LIMIT 1',
                    [tid]
                  )
                  if (!existingTele || existingTele.length === 0) {
                    await connection.execute(
                      'INSERT INTO telemetry_data (device_id, `show`, meter, control, setup, timer, device_groups, units, feedback, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())',
                      [tid, '{}', null, null, null, null, null, null, null]
                    )
                  }
                }
                const placeholders = targetIds.map(() => '?').join(',')
                await connection.execute(
                  `UPDATE telemetry_data SET ${setClauses.join(', ')} WHERE device_id IN (${placeholders})`,
                  [...values, ...targetIds]
                )
              }
              if (Array.isArray(remove_channels) && remove_channels.length > 0 && targetIds.length > 0) {
                const removeSet = new Set(
                  remove_channels
                    .map((c: any) => String(c || '').trim().toLowerCase())
                    .filter((c: string) => /^m\d+$/i.test(c))
                )
                if (removeSet.size > 0) {
                  const stripKeys = (rawVal: any) => {
                    if (!rawVal) return null
                    try {
                      const obj = typeof rawVal === 'string' ? JSON.parse(rawVal) : { ...rawVal }
                      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null
                      let changed = false
                      Object.keys(obj).forEach((k) => {
                        if (removeSet.has(k.toLowerCase())) {
                          delete obj[k]
                          changed = true
                        }
                      })
                      if (obj.measurements && typeof obj.measurements === 'object') {
                        Object.keys(obj.measurements).forEach((k) => {
                          if (removeSet.has(k.toLowerCase())) {
                            delete obj.measurements[k]
                            changed = true
                          }
                        })
                      }
                      return changed ? JSON.stringify(obj) : null
                    } catch {
                      return null
                    }
                  }
                  const placeholders = targetIds.map(() => '?').join(',')
                  const [teleRows]: any = await connection.execute(
                    `SELECT id, \`show\` FROM telemetry_data WHERE device_id IN (${placeholders})`,
                    targetIds
                  )
                  for (const tr of teleRows || []) {
                    const nextShow = stripKeys(tr.show)
                    if (nextShow !== null) {
                      await connection.execute(
                        'UPDATE telemetry_data SET `show` = ?, recorded_at = recorded_at WHERE id = ?',
                        [nextShow, tr.id]
                      )
                    }
                  }
                }
              }
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: true, message: 'Đã lưu cột meter / control / setup / timer / device_groups / units / feedback thành công', device_ids: targetIds, meter, control, setup, timer, device_groups, units, feedback }))
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, message: err.message }))
            } finally {
              if (connection) await connection.end()
            }
          })
          return
        }

        // POST /api/telemetry-data/init-missing (Khởi tạo hàng trống telemetry_data cho các thiết bị đã có trong devices nhưng chưa có trên bảng vận hành)
        if (url.pathname === '/api/telemetry-data/init-missing' && req.method === 'POST') {
          let connection: mysql.Connection | null = null
          try {
            connection = await mysql.createConnection(mysqlConfig)
            try { await connection.execute('ALTER TABLE telemetry_data ADD COLUMN meter TEXT DEFAULT NULL') } catch {}
            try { await connection.execute('ALTER TABLE telemetry_data ADD COLUMN control TEXT DEFAULT NULL') } catch {}
            try { await connection.execute('ALTER TABLE telemetry_data ADD COLUMN setup TEXT DEFAULT NULL') } catch {}
            try { await connection.execute('ALTER TABLE telemetry_data ADD COLUMN timer TEXT DEFAULT NULL') } catch {}
            const [missingDevs]: any = await connection.execute(`
              SELECT d.device_id
              FROM devices d
              LEFT JOIN telemetry_data t ON t.device_id = d.device_id
              WHERE t.id IS NULL
            `)
            let created = 0
            for (const row of missingDevs || []) {
              const devId = Number(row.device_id)
              if (devId > 0) {
                await connection.execute(
                  'INSERT INTO telemetry_data (device_id, `show`, meter, control, setup, timer, recorded_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
                  [devId, '{}', null, null, null, null]
                )
                created++
              }
            }
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({
              success: true,
              created,
              message: created > 0
                ? `Đã đồng bộ khởi tạo ${created} thiết bị chưa có kênh sang bảng vận hành`
                : 'Tất cả thiết bị trong danh mục dự án đều đã có mặt trên bảng vận hành'
            }))
          } catch (err: any) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message }))
          } finally {
            if (connection) await connection.end()
          }
          return
        }

        // GET /api/app/android-latest & /download/android (tự động lấy bản APK mới nhất khi chạy dev)
        if ((url.pathname === '/api/app/android-latest' || url.pathname === '/download/android') && req.method === 'GET') {
          const searchDirs = [
            path.resolve(process.cwd(), '../AAA_Backend/uploads/app'),
            path.resolve(process.cwd(), '../AAA_Android'),
          ]
          const candidates: {
            fileName: string
            fullPath: string
            sizeBytes: number
            mtimeMs: number
            versionTuple: [number, number, number] | null
            version: string | null
          }[] = []

          for (const dir of searchDirs) {
            try {
              if (!fs.existsSync(dir)) continue
              for (const name of fs.readdirSync(dir)) {
                if (!name.toLowerCase().endsWith('.apk')) continue
                const fullPath = path.join(dir, name)
                const stat = fs.statSync(fullPath)
                if (!stat.isFile()) continue
                const m = name.match(/v?(\d+)\.(\d+)\.(\d+)/i)
                const versionTuple: [number, number, number] | null = m
                  ? [Number(m[1]), Number(m[2]), Number(m[3])]
                  : null
                candidates.push({
                  fileName: name,
                  fullPath,
                  sizeBytes: stat.size,
                  mtimeMs: stat.mtimeMs,
                  versionTuple,
                  version: versionTuple ? `v${versionTuple.join('.')}` : null,
                })
              }
            } catch {
              // ignore
            }
          }

          candidates.sort((a, b) => {
            if (a.versionTuple && b.versionTuple) {
              for (let i = 0; i < 3; i += 1) {
                if (a.versionTuple[i] !== b.versionTuple[i]) return b.versionTuple[i] - a.versionTuple[i]
              }
            } else if (a.versionTuple && !b.versionTuple) {
              return -1
            } else if (!a.versionTuple && b.versionTuple) {
              return 1
            }
            return b.mtimeMs - a.mtimeMs
          })

          const latest = candidates[0] || null
          if (url.pathname === '/api/app/android-latest') {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify(
                latest
                  ? {
                      available: true,
                      fileName: latest.fileName,
                      version: latest.version || 'v1.1.0',
                      sizeBytes: latest.sizeBytes,
                      downloadUrl: '/download/android',
                    }
                  : {
                      available: false,
                      fileName: 'Smart_IOT_3AHOME_v1.1.0.apk',
                      version: 'v1.1.0',
                      sizeBytes: 0,
                      downloadUrl: '/download/android',
                    }
              )
            )
            return
          }

          if (!latest) {
            res.statusCode = 404
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: 'Chưa tìm thấy tệp .apk' }))
            return
          }

          res.setHeader('Content-Type', 'application/vnd.android.package-archive')
          res.setHeader('Content-Disposition', `attachment; filename="${latest.fileName}"`)
          res.setHeader('Content-Length', String(latest.sizeBytes))
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
          fs.createReadStream(latest.fullPath).pipe(res)
          return
        }

        // DELETE /api/telemetry-data/:deviceId (Xoá hàng tương ứng trong bảng telemetry_data)
        if (url.pathname.match(/^\/api\/telemetry-data\/\d+$/) && req.method === 'DELETE') {
          const deviceId = Number(url.pathname.split('/')[3])
          let connection: mysql.Connection | null = null
          try {
            connection = await mysql.createConnection(mysqlConfig)
            await connection.execute('DELETE FROM telemetry_data WHERE device_id = ?', [deviceId])
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: true, message: 'Đã xoá hàng trong bảng telemetry_data thành công', device_id: deviceId }))
          } catch (err: any) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ success: false, message: err.message }))
          } finally {
            if (connection) await connection.end()
          }
          return
        }

        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), mysqlSimuPlugin()],
  server: {
    proxy: {
      '/api/licenses': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})
