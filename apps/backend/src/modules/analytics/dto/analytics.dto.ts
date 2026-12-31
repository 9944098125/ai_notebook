import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ANALYTICS_RANGES = ['7d', '30d', '90d', 'all'] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export class AnalyticsQueryDto {
  @ApiPropertyOptional({ enum: ANALYTICS_RANGES, default: '30d' })
  @IsOptional()
  @IsIn(ANALYTICS_RANGES)
  range?: AnalyticsRange = '30d';

  @ApiPropertyOptional({ default: 'UTC', description: 'IANA timezone identifier' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  tz?: string = 'UTC';
}

export class AnalyticsOverviewDto {
  @ApiProperty() totalTopics!: number;
  @ApiProperty() activeTopics!: number;
  @ApiProperty() archivedTopics!: number;
  @ApiProperty() completedTopics!: number;
  @ApiProperty() inProgressTopics!: number;
  @ApiProperty() notStartedTopics!: number;
  @ApiProperty() totalNotebooks!: number;
  @ApiProperty() favoriteNotebooks!: number;
  @ApiProperty() independentNotebooks!: number;
  @ApiProperty() totalPages!: number;
  @ApiProperty() totalVersions!: number;
  @ApiProperty() totalAssets!: number;
  @ApiProperty() totalAssetBytes!: number;
  @ApiProperty() totalAiMessages!: number;
  @ApiProperty() totalAiTokens!: number;
}

export class AnalyticsTrendPointDto {
  @ApiProperty() date!: string;
  @ApiProperty() pagesUpdated!: number;
  @ApiProperty() notebooksCreated!: number;
  @ApiProperty() topicsCreated!: number;
  @ApiProperty() aiMessages!: number;
}

export class AnalyticsBreakdownItemDto {
  @ApiProperty() key!: string;
  @ApiProperty() count!: number;
}

export class AnalyticsRecentPageDto {
  @ApiProperty() id!: string;
  @ApiProperty() notebookId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() pageNumber!: number;
  @ApiProperty() updatedAt!: string;
}

export class AnalyticsSummaryResponseDto {
  @ApiProperty() range!: {
    key: AnalyticsRange;
    startDate: string;
    endDate: string;
    timezone: string;
  };
  @ApiProperty({ type: AnalyticsOverviewDto }) overview!: AnalyticsOverviewDto;
  @ApiProperty({ type: [AnalyticsTrendPointDto] }) activityTrend!: AnalyticsTrendPointDto[];
  @ApiProperty({ type: [AnalyticsBreakdownItemDto] })
  topicsBreakdown!: AnalyticsBreakdownItemDto[];
  @ApiProperty({ type: [AnalyticsBreakdownItemDto] })
  templatesBreakdown!: AnalyticsBreakdownItemDto[];
  @ApiProperty({ type: [AnalyticsRecentPageDto] }) recentPages!: AnalyticsRecentPageDto[];
}
