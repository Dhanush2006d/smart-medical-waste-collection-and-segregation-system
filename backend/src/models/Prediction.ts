import mongoose, { Schema, Document } from 'mongoose';

export interface IPrediction extends Document {
  hospitalId?: mongoose.Types.ObjectId;
  hospitalName: string;
  method: 'MOVING_AVERAGE_LINEAR_REGRESSION';
  horizonDays: number;
  historicalPoints: { date: string; actualKg: number }[];
  predictedPoints: { date: string; predictedKg: number; lowerBoundKg: number; upperBoundKg: number }[];
  isEstimate: boolean;
  generatedAt: Date;
}

const predictionSchema = new Schema<IPrediction>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', index: true },
    hospitalName: { type: String, required: true },
    method: {
      type: String,
      default: 'MOVING_AVERAGE_LINEAR_REGRESSION'
    },
    horizonDays: { type: Number, default: 7 },
    historicalPoints: [
      {
        date: { type: String, required: true },
        actualKg: { type: Number, required: true }
      }
    ],
    predictedPoints: [
      {
        date: { type: String, required: true },
        predictedKg: { type: Number, required: true },
        lowerBoundKg: { type: Number, required: true },
        upperBoundKg: { type: Number, required: true }
      }
    ],
    isEstimate: { type: Boolean, default: true },
    generatedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

export const Prediction = mongoose.model<IPrediction>('Prediction', predictionSchema);
