import mongoose, { Schema, Document } from 'mongoose';

export interface IDepartment extends Document {
  hospitalId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  floorOrBlock?: string;
  headOfDepartment?: string;
  contactExtension?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<IDepartment>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    floorOrBlock: { type: String, trim: true },
    headOfDepartment: { type: String, trim: true },
    contactExtension: { type: String, trim: true },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

departmentSchema.index({ hospitalId: 1, code: 1 }, { unique: true });

export const Department = mongoose.model<IDepartment>('Department', departmentSchema);
