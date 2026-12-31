import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const HANDWRITING_MAX_STROKES = 100;
export const HANDWRITING_MAX_IMAGE_DATA_URL_LENGTH = 2_000_000;

export class RecognizeHandwritingDto {
  @ApiProperty({ type: [String], description: 'Selected ink stroke object IDs' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(HANDWRITING_MAX_STROKES)
  @IsMongoId({ each: true })
  strokeIds!: string[];

  @ApiProperty({ description: 'PNG data URL rendered from the selected strokes only' })
  @IsString()
  @MaxLength(HANDWRITING_MAX_IMAGE_DATA_URL_LENGTH, {
    message: 'Rendered handwriting image exceeds maximum allowed size.',
  })
  @Matches(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, {
    message: 'imageDataUrl must be a valid base64-encoded PNG data URL.',
  })
  imageDataUrl!: string;

  @ApiPropertyOptional({ maxLength: 16 })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  languageHint?: string;
}

export class HandwritingAlternativeDto {
  @ApiProperty()
  text!: string;

  @ApiPropertyOptional()
  confidence?: number;
}

export class HandwritingRecognitionResponseDto {
  @ApiProperty()
  text!: string;

  @ApiPropertyOptional()
  confidence?: number;

  @ApiPropertyOptional()
  language?: string;

  @ApiPropertyOptional({ type: () => [HandwritingAlternativeDto] })
  alternatives?: HandwritingAlternativeDto[];
}
