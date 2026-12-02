const prisma = require('../lib/prisma');

class UserService {
  async createUser(data) {
    return await prisma.user.create({
      data: {
        ...data,
        settings: {
          create: {}
        }
      },
      include: { settings: true }
    });
  }

  async getUserById(id) {
    return await prisma.user.findUnique({
      where: { id },
      include: { settings: true }
    });
  }

  async getUserByDiscordId(discordId) {
    return await prisma.user.findUnique({
      where: { discordId },
      include: { settings: true }
    });
  }

  async getUserByEmail(email) {
    return await prisma.user.findUnique({
      where: { email },
      include: { settings: true }
    });
  }

  async updateUser(id, data) {
    return await prisma.user.update({
      where: { id },
      data,
      include: { settings: true }
    });
  }

  async createNotification(userId, notificationData) {
    return await prisma.notification.create({
      data: {
        userId,
        ...notificationData
      }
    });
  }

  async getUserNotifications(userId) {
    return await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
  }
}

module.exports = new UserService();
