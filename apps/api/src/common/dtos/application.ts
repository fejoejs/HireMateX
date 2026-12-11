import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsMongoId,
  IsIn,
} from 'class-validator';

export class CreateApplicationDto {
  @IsMongoId({ message: 'Invalid job ID format' })
  @IsNotEmpty()
  jobId: string;
}

export class UpdateStatusDto {
  @IsString()
  @IsNotEmpty()
  @IsIn([
    'Matched',
    'Tailored',
    'Applied',
    'Interviewing',
    'Offered',
    'Rejected',
  ])
  status: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateCoverLetterDto {
  @IsString()
  @IsNotEmpty()
  coverLetter: string;
}
