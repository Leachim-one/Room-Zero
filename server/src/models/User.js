import mongoose from 'mongoose';
import { env } from '../config/env.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false, // Exclude password hash from queries by default
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxLength: 50,
    },
    timezone: {
      type: String,
      default: env.DEFAULT_TZ,
      trim: true,
    },
    role: {
      type: String,
      enum: ['trainee', 'admin'],
      default: 'trainee',
    },
    signupDate: {
      type: Date,
      default: Date.now,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    preferences: {
      quietHours: {
        enabled: { type: Boolean, default: true },
        start: { type: String, default: '22:00' },
        end: { type: String, default: '07:00' },
      },
    },
    homeLocation: {
      city: { type: String, trim: true, maxlength: 80, default: '' },
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null },
      timezone: { type: String, trim: true, maxlength: 64, default: '' },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
