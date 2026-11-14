import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

const stages = ['IDEA', 'DEVELOPMENT', 'PRODUCTION', 'POST_PRODUCTION', 'DISTRIBUTION'] as const;
const formats = ['SHORT', 'FEATURE', 'DOCUMENTARY', 'ANIMATION', 'SERIES'] as const;
const premiere = ['UNPREMIERED', 'PREMIERED', 'UNKNOWN'] as const;
const opportunityTypes = ['FUNDING', 'FESTIVAL', 'MARKET', 'LOCATION', 'INDUSTRY_CONTACT'] as const;

export class UpdateProjectDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) title?: string;
  @IsOptional() @IsIn(formats) format?: string;
  @IsOptional() @IsIn(stages) stage?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) country?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) languages?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1440) runtimeMinutes?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(2_000_000_000) budgetEur?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(2_000_000_000) financedEur?: number;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(12000) synopsis?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) themes?: string[];
  @IsOptional() @IsIn(premiere) premiereStatus?: string;
}

export class OpportunityQueryDto {
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsIn(opportunityTypes) type?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
}

export class ResearchDto {
  @IsString() projectId!: string;
  @IsIn(opportunityTypes) kind!: string;
}

export class ExplainDto {
  @IsString() projectId!: string;
  @IsString() opportunityId!: string;
}

export class ChatDto {
  @IsString() projectId!: string;
  @IsString() @MinLength(2) @MaxLength(1200) question!: string;
}
