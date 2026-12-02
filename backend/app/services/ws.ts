import { Server } from 'socket.io'
import server from '@adonisjs/core/services/server'
import db from '@adonisjs/lucid/services/db'

// socket.io server
class Ws {
  io: Server | undefined

  boot() {
    if (this.io) return
    this.io = new Server(server.getNodeServer(), {
      cors: { origin: '*' },
    })
  }

  // poslanie udalosti konkretnemu pouzivatelovi
  toUsers(userIds: number[], event: string, payload: unknown = {}) {
    for (const id of new Set(userIds)) {
      this.io?.to(`user:${id}`).emit(event, payload)
    }
  }

  // poslanie udalosti iba pouzivatelom, ktori nie su offline
  async toOnlineUsers(userIds: number[], event: string, payload: unknown = {}) {
    if (!userIds.length) return
    const rows = await db
      .from('users')
      .whereIn('id', [...new Set(userIds)])
      .whereNot('status', 'offline')
      .select('id')
    this.toUsers(
      rows.map((row) => row.id as number),
      event,
      payload
    )
  }

  // ID vsetkych clenov kanala
  async memberIds(channelId: number) {
    const rows = await db.from('channel_members').where('channel_id', channelId).select('user_id')
    return rows.map((row) => row.user_id as number)
  }

  // ID vsetkych pouzivatelov, s ktorymi ma pouzivatel spolocny kanal (vratane jeho)
  async coMemberIds(userId: number) {
    const rows = await db
      .from('channel_members')
      .whereIn(
        'channel_id',
        db.from('channel_members').where('user_id', userId).select('channel_id')
      )
      .distinct('user_id')
    const ids = rows.map((row) => row.user_id as number)
    return ids.includes(userId) ? ids : [...ids, userId]
  }

  async isMember(channelId: number, userId: number) {
    const row = await db
      .from('channel_members')
      .where('channel_id', channelId)
      .where('user_id', userId)
      .first()
    return !!row
  }
}

export default new Ws()