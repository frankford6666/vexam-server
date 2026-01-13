import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { registerSchema, loginSchema, validate } from '../middleware/validation.js';
import { authenticate } from '../middleware/auth.js';
import { generateVerificationCode, sendVerificationEmail } from '../lib/email.js';

const router = express.Router();

// Generate tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
  
  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

  return { accessToken, refreshToken };
};

// Register
router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { username, email, password, displayName } = req.body;

    // Check if user exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
    });

    if (existingUser) {
      return res.status(409).json({
        error: existingUser.email === email 
          ? 'Email already registered' 
          : 'Username already taken',
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user
    const user = await prisma.user.create({
      data: {
        username,
        email,
        passwordHash,
        displayName: displayName || username,
      },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        level: true,
        xp: true,
        role: true,
        createdAt: true,
      },
    });

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user.id);

    // Store refresh token (delete old ones first)
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id }
    });
    
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      },
    });

    res.status(201).json({
      user,
      accessToken,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { username, password, deviceId, guardCode } = req.body;

    // Find user by email or username
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: username },
          { username: username }
        ]
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.passwordHash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check Deveam Guard
    if (user.guardEnabled) {
      const trustedDevices = JSON.parse(user.trustedDevices || '[]');
      const isDeviceTrusted = deviceId && trustedDevices.includes(deviceId);

      if (!isDeviceTrusted) {
        // If no guard code provided, send one
        if (!guardCode) {
          // Delete old guard codes
          await prisma.verificationCode.deleteMany({
            where: { email: user.email, type: 'GUARD_CODE' },
          });

          // Generate new code
          const code = generateVerificationCode();

          await prisma.verificationCode.create({
            data: {
              email: user.email,
              code,
              type: 'GUARD_CODE',
              expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
            },
          });

          // Send email
          const { sendGuardCodeEmail } = await import('../lib/email.js');
          await sendGuardCodeEmail(user.email, code);

          return res.status(403).json({ 
            error: 'Deveam Guard code required',
            guardRequired: true,
            email: user.email.replace(/(.{2})(.*)(@.*)/, '$1***$3')
          });
        }

        // Verify guard code
        const verification = await prisma.verificationCode.findFirst({
          where: {
            email: user.email,
            code: guardCode,
            type: 'GUARD_CODE',
            used: false,
            expiresAt: { gt: new Date() },
          },
        });

        if (!verification) {
          return res.status(401).json({ error: 'Invalid or expired Deveam Guard code' });
        }

        // Mark code as used
        await prisma.verificationCode.update({
          where: { id: verification.id },
          data: { used: true },
        });

        // Add device to trusted list if deviceId provided
        if (deviceId) {
          trustedDevices.push(deviceId);
          await prisma.user.update({
            where: { id: user.id },
            data: { trustedDevices: JSON.stringify(trustedDevices) },
          });
        }
      }
    }

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user.id);

    // Store refresh token (delete old ones first to avoid duplicates)
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id }
    });
    
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Update last online
    await prisma.user.update({
      where: { id: user.id },
      data: { lastOnline: new Date(), status: 'online' },
    });

    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        bannerUrl: user.bannerUrl,
        level: user.level,
        xp: user.xp,
        role: user.role,
        createdAt: user.createdAt,
      },
      accessToken,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    // Check if token exists in database
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    // Delete all old refresh tokens for this user
    await prisma.refreshToken.deleteMany({
      where: { userId: decoded.userId },
    });

    // Generate new tokens
    const tokens = generateTokens(decoded.userId);

    // Store new refresh token
    await prisma.refreshToken.create({
      data: {
        token: tokens.refreshToken,
        userId: decoded.userId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    res.json(tokens);
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
    next(error);
  }
});

// Logout
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    // Delete refresh token if provided
    if (refreshToken) {
      await prisma.refreshToken.deleteMany({
        where: { token: refreshToken },
      });
    }

    // Update user status
    await prisma.user.update({
      where: { id: req.user.id },
      data: { status: 'offline', lastOnline: new Date() },
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

// Get current user
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        bannerUrl: true,
        bio: true,
        level: true,
        xp: true,
        role: true,
        profileVisibility: true,
        status: true,
        createdAt: true,
        _count: {
          select: {
            library: true,
            reviews: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Change password
router.put('/password', authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    const validPassword = await bcrypt.compare(currentPassword, user.passwordHash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash: newPasswordHash },
    });

    // Invalidate all refresh tokens
    await prisma.refreshToken.deleteMany({
      where: { userId: req.user.id },
    });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
});

// Send verification code to email
router.post('/send-verification', async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Check if email already registered
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Delete old verification codes for this email
    await prisma.verificationCode.deleteMany({
      where: { email, type: 'EMAIL_VERIFY' },
    });

    // Generate new code
    const code = generateVerificationCode();

    // Store code in database
    await prisma.verificationCode.create({
      data: {
        email,
        code,
        type: 'EMAIL_VERIFY',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
      },
    });

    // Send email
    const sent = await sendVerificationEmail(email, code);

    if (!sent) {
      return res.status(500).json({ error: 'Failed to send verification email' });
    }

    res.json({ message: 'Verification code sent' });
  } catch (error) {
    next(error);
  }
});

// Verify email code
router.post('/verify-email', async (req, res, next) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ error: 'Email and code are required' });
    }

    // Find verification code
    const verification = await prisma.verificationCode.findFirst({
      where: {
        email,
        code,
        type: 'EMAIL_VERIFY',
        used: false,
        expiresAt: { gt: new Date() },
      },
    });

    if (!verification) {
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }

    // Mark code as used
    await prisma.verificationCode.update({
      where: { id: verification.id },
      data: { used: true },
    });

    res.json({ verified: true, message: 'Email verified successfully' });
  } catch (error) {
    next(error);
  }
});

// Resend verification code
router.post('/resend-verification', async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Check rate limit (1 code per minute)
    const recentCode = await prisma.verificationCode.findFirst({
      where: {
        email,
        type: 'EMAIL_VERIFY',
        createdAt: { gt: new Date(Date.now() - 60 * 1000) },
      },
    });

    if (recentCode) {
      return res.status(429).json({ error: 'Please wait before requesting a new code' });
    }

    // Delete old codes
    await prisma.verificationCode.deleteMany({
      where: { email, type: 'EMAIL_VERIFY' },
    });

    // Generate new code
    const code = generateVerificationCode();

    await prisma.verificationCode.create({
      data: {
        email,
        code,
        type: 'EMAIL_VERIFY',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const sent = await sendVerificationEmail(email, code);

    if (!sent) {
      return res.status(500).json({ error: 'Failed to send verification email' });
    }

    res.json({ message: 'Verification code resent' });
  } catch (error) {
    next(error);
  }
});

// Request password reset
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { emailOrUsername } = req.body;

    if (!emailOrUsername) {
      return res.status(400).json({ error: 'Email or username is required' });
    }

    // Find user by email or username
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: emailOrUsername },
          { username: emailOrUsername }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    // Delete old reset codes
    await prisma.verificationCode.deleteMany({
      where: { email: user.email, type: 'PASSWORD_RESET' },
    });

    // Generate new code
    const code = generateVerificationCode();

    await prisma.verificationCode.create({
      data: {
        email: user.email,
        code,
        type: 'PASSWORD_RESET',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const { sendPasswordResetEmail } = await import('../lib/email.js');
    const sent = await sendPasswordResetEmail(user.email, code);

    if (!sent) {
      return res.status(500).json({ error: 'Failed to send reset email' });
    }

    // Return masked email for UI
    const maskedEmail = user.email.replace(/(.{2})(.*)(@.*)/, '$1***$3');
    res.json({ message: 'Reset code sent', email: maskedEmail });
  } catch (error) {
    next(error);
  }
});

// Verify password reset code
router.post('/verify-reset-code', async (req, res, next) => {
  try {
    const { emailOrUsername, code } = req.body;

    if (!emailOrUsername || !code) {
      return res.status(400).json({ error: 'Email/username and code are required' });
    }

    // Find user
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: emailOrUsername },
          { username: emailOrUsername }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    // Find verification code
    const verification = await prisma.verificationCode.findFirst({
      where: {
        email: user.email,
        code,
        type: 'PASSWORD_RESET',
        used: false,
        expiresAt: { gt: new Date() },
      },
    });

    if (!verification) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }

    res.json({ verified: true, email: user.email });
  } catch (error) {
    next(error);
  }
});

// Reset password
router.post('/reset-password', async (req, res, next) => {
  try {
    const { emailOrUsername, code, newPassword } = req.body;

    if (!emailOrUsername || !code || !newPassword) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    // Find user
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: emailOrUsername },
          { username: emailOrUsername }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    // Verify code
    const verification = await prisma.verificationCode.findFirst({
      where: {
        email: user.email,
        code,
        type: 'PASSWORD_RESET',
        used: false,
        expiresAt: { gt: new Date() },
      },
    });

    if (!verification) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }

    // Hash new password
    const bcrypt = await import('bcryptjs');
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // Update password
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    // Mark code as used
    await prisma.verificationCode.update({
      where: { id: verification.id },
      data: { used: true },
    });

    // Invalidate all refresh tokens
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id },
    });

    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    next(error);
  }
});

// Enable Deveam Guard
router.post('/guard/enable', authenticate, async (req, res, next) => {
  try {
    const { deviceId } = req.body;

    // Add current device to trusted list
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const trustedDevices = JSON.parse(user.trustedDevices || '[]');
    
    if (deviceId && !trustedDevices.includes(deviceId)) {
      trustedDevices.push(deviceId);
    }

    await prisma.user.update({
      where: { id: req.user.id },
      data: { 
        guardEnabled: true,
        trustedDevices: JSON.stringify(trustedDevices)
      },
    });

    res.json({ message: 'Deveam Guard enabled', guardEnabled: true });
  } catch (error) {
    next(error);
  }
});

// Disable Deveam Guard
router.post('/guard/disable', authenticate, async (req, res, next) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password required to disable Guard' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const validPassword = await bcrypt.compare(password, user.passwordHash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    await prisma.user.update({
      where: { id: req.user.id },
      data: { 
        guardEnabled: false,
        trustedDevices: '[]'
      },
    });

    res.json({ message: 'Deveam Guard disabled', guardEnabled: false });
  } catch (error) {
    next(error);
  }
});

// Get Guard status
router.get('/guard/status', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ 
      where: { id: req.user.id },
      select: { guardEnabled: true, trustedDevices: true }
    });

    const trustedDevices = JSON.parse(user.trustedDevices || '[]');

    res.json({ 
      guardEnabled: user.guardEnabled,
      trustedDevicesCount: trustedDevices.length
    });
  } catch (error) {
    next(error);
  }
});

// Remove trusted device
router.post('/guard/remove-device', authenticate, async (req, res, next) => {
  try {
    const { deviceId } = req.body;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    let trustedDevices = JSON.parse(user.trustedDevices || '[]');
    
    trustedDevices = trustedDevices.filter(d => d !== deviceId);

    await prisma.user.update({
      where: { id: req.user.id },
      data: { trustedDevices: JSON.stringify(trustedDevices) },
    });

    res.json({ message: 'Device removed', trustedDevicesCount: trustedDevices.length });
  } catch (error) {
    next(error);
  }
});

// Remove all trusted devices (force re-auth everywhere)
router.post('/guard/remove-all-devices', authenticate, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { trustedDevices: '[]' },
    });

    // Also invalidate all refresh tokens
    await prisma.refreshToken.deleteMany({
      where: { userId: req.user.id },
    });

    res.json({ message: 'All devices removed and sessions invalidated' });
  } catch (error) {
    next(error);
  }
});

export default router;
