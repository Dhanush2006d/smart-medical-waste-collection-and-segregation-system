import mongoose, { Schema, Document } from 'mongoose';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'HOSPITAL_ADMIN'
  | 'COLLECTION_AGENT'
  | 'TREATMENT_OPERATOR';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  organizationId?: mongoose.Types.ObjectId;
  organizationType?: 'HOSPITAL' | 'TREATMENT_FACILITY' | 'SYSTEM';
  phone?: string;
  isActive: boolean;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      required: true,
      enum: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'COLLECTION_AGENT', 'TREATMENT_OPERATOR']
    },
    organizationId: { type: Schema.Types.ObjectId, index: true },
    organizationType: {
      type: String,
      enum: ['HOSPITAL', 'TREATMENT_FACILITY', 'SYSTEM'],
      default: 'SYSTEM'
    },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true, index: true },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    lastLoginAt: { type: Date }
  },
  { timestamps: true }
);

userSchema.index({ role: 1, organizationId: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
