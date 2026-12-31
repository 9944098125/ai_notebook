import { Body, Controller, Delete, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { RecordRecentSearchDto, SearchQueryDto, SearchSuggestionsQueryDto } from './dto/search.dto';
import { SearchIndexingService } from './search-indexing.service';
import { SearchService } from './search.service';

@ApiTags('Search')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('search')
export class SearchController {
  constructor(
    private readonly searchService: SearchService,
    private readonly indexingService: SearchIndexingService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Search across topics, notebooks, pages, images, and OCR text' })
  @ApiResponse({ status: 200, description: 'Paginated owner-scoped search results' })
  search(@CurrentUser() user: SafeUserDto, @Query() query: SearchQueryDto) {
    return this.searchService.search(user.id, query);
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Get fast typeahead suggestions for the authenticated user' })
  @ApiResponse({ status: 200, description: 'Bounded typeahead suggestions' })
  suggestions(@CurrentUser() user: SafeUserDto, @Query() query: SearchSuggestionsQueryDto) {
    return this.searchService.getSuggestions(user.id, query);
  }

  @Get('recent')
  @ApiOperation({ summary: 'List recent search queries for the authenticated user' })
  listRecent(@CurrentUser() user: SafeUserDto) {
    return this.searchService.listRecentSearches(user.id);
  }

  @Post('recent')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Record a submitted search query in user history' })
  recordRecent(@CurrentUser() user: SafeUserDto, @Body() body: RecordRecentSearchDto) {
    return this.searchService.recordRecentSearch(user.id, body.q);
  }

  @Delete('recent')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Clear recent search history for the authenticated user' })
  clearRecent(@CurrentUser() user: SafeUserDto) {
    return this.searchService.clearRecentSearches(user.id);
  }

  @Post('reindex')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Reconcile search projections for the authenticated user' })
  reindex(@CurrentUser() user: SafeUserDto) {
    return this.indexingService.reconcileOwnerProjections(user.id);
  }
}
