import { z } from 'zod';

export const registerSchema = z.object({
  username: z.string()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(6, 'Password must be at least 6 characters')
    .max(100, 'Password must be at most 100 characters'),
  displayName: z.string().max(50).optional(),
});

export const loginSchema = z.object({
  username: z.string().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const updateUserSchema = z.object({
  displayName: z.string().max(50).optional(),
  bio: z.string().max(500).optional(),
  profileVisibility: z.enum(['PUBLIC', 'FRIENDS', 'PRIVATE']).optional(),
  status: z.string().max(100).optional(),
});

export const gameSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100),
  description: z.string().min(10, 'Description must be at least 10 characters').max(5000),
  shortDesc: z.string().max(200).optional(),
  price: z.number().min(0).default(0),
  genres: z.array(z.string()).min(1, 'At least one genre is required'),
  tags: z.array(z.string()).optional().default([]),
  minOS: z.string().optional(),
  minProcessor: z.string().optional(),
  minMemory: z.string().optional(),
  minStorage: z.string().optional(),
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().max(100).optional(),
  content: z.string().min(10, 'Review must be at least 10 characters').max(2000),
  recommended: z.boolean().default(true),
});

export const messageSchema = z.object({
  content: z.string().min(1).max(2000),
});

export const validate = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      res.status(400).json({
        error: 'Validation error',
        details: error.errors,
      });
    }
  };
};
