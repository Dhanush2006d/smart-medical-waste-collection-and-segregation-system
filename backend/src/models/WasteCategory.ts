import mongoose, { Schema, Document } from 'mongoose';

export type WasteColorCode = 'YELLOW' | 'RED' | 'WHITE' | 'BLUE';

export interface IWasteCategory extends Document {
  name: string;
  color: WasteColorCode;
  colorHex: string;
  regulatorySchedule: string;
  description: string;
  acceptedWasteTypes: string[];
  segregationInstructions: string;
  handlingRequirements: string;
  treatmentOptions: string[];
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const wasteCategorySchema = new Schema<IWasteCategory>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    color: {
      type: String,
      required: true,
      unique: true,
      enum: ['YELLOW', 'RED', 'WHITE', 'BLUE']
    },
    colorHex: { type: String, required: true },
    regulatorySchedule: {
      type: String,
      required: true,
      default: 'BMW Management Rules, 2016 - Schedule I'
    },
    description: { type: String, required: true },
    acceptedWasteTypes: [{ type: String, required: true }],
    segregationInstructions: { type: String, required: true },
    handlingRequirements: { type: String, required: true },
    treatmentOptions: [{ type: String }],
    enabled: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const WasteCategory = mongoose.model<IWasteCategory>('WasteCategory', wasteCategorySchema);
