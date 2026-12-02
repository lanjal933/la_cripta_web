const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');


// Create matchmaking search
router.post('/search', auth, async (req, res) => {
  try {
    const { activityType, level, timezone, language } = req.body;
    
    // Cancel any existing active search
    await prisma.matchmakingSearch.updateMany({
      where: { 
        userId: req.user.id,
        isActive: true 
      },
      data: { isActive: false }
    });

    // Create new search
    const search = await prisma.matchmakingSearch.create({
      data: {
        userId: req.user.id,
        activityType,
        level,
        timezone,
        language: language || 'es',
        expiresAt: new Date(Date.now() + 30 * 60 * 1000) // 30 minutes
      }
    });

    // Notify via Socket.IO
    const io = req.app.get('io');
    io.to('matchmaking').emit('new-search', search);

    res.json(search);
  } catch (error) {
    console.error('Matchmaking search error:', error);
    res.status(500).json({ error: 'Failed to create search' });
  }
});

// Cancel matchmaking search
router.delete('/search', auth, async (req, res) => {
  try {
    await prisma.matchmakingSearch.updateMany({
      where: { 
        userId: req.user.id,
        isActive: true 
      },
      data: { isActive: false }
    });

    const io = req.app.get('io');
    io.to('matchmaking').emit('search-cancelled', { userId: req.user.id });

    res.json({ message: 'Search cancelled' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to cancel search' });
  }
});

// Get my active search
router.get('/my-search', auth, async (req, res) => {
  try {
    const search = await prisma.matchmakingSearch.findFirst({
      where: { 
        userId: req.user.id,
        isActive: true 
      }
    });
    res.json(search || null);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get search' });
  }
});

// Get active searches
router.get('/active', auth, async (req, res) => {
  try {
    const { activityType, level, timezone } = req.query;
    
    const where = {
      isActive: true,
      expiresAt: { gt: new Date() },
      userId: { not: req.user.id }
    };

    if (activityType) where.activityType = activityType;
    if (level) where.level = level;
    if (timezone) where.timezone = timezone;

    const searches = await prisma.matchmakingSearch.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            avatar: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(searches);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get active searches' });
  }
});

// Check for matches
router.post('/check-matches', auth, async (req, res) => {
  try {
    const mySearch = await prisma.matchmakingSearch.findFirst({
      where: { 
        userId: req.user.id,
        isActive: true 
      }
    });

    if (!mySearch) {
      return res.json({ matches: [] });
    }

    // Find compatible searches
    const matches = await prisma.matchmakingSearch.findMany({
      where: {
        isActive: true,
        expiresAt: { gt: new Date() },
        userId: { not: req.user.id },
        activityType: mySearch.activityType,
        OR: [
          { level: mySearch.level },
          { level: null },
          { level: '' }
        ]
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            avatar: true
          }
        }
      }
    });

    res.json({ matches });
  } catch (error) {
    res.status(500).json({ error: 'Failed to check matches' });
  }
});

module.exports = router;
