import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';
import { NotebooksModule } from '../notebooks/notebooks.module';
import { Notebook, NotebookSchema } from '../notebooks/schemas/notebook.schema';
import { PageObjectsModule } from '../page-objects/page-objects.module';
import { SearchModule } from '../search/search.module';
import { UsersModule } from '../users/users.module';
import { PagesController, PageTemplatesController } from './pages.controller';
import { PagesService } from './pages.service';
import { PageVersionsController } from './page-versions.controller';
import { PageVersionsService } from './page-versions.service';
import { NotebookPage, NotebookPageSchema } from './schemas/notebook-page.schema';
import { PageVersion, PageVersionSchema } from './schemas/page-version.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageVersion.name, schema: PageVersionSchema },
      { name: Notebook.name, schema: NotebookSchema },
    ]),
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
    forwardRef(() => AssetsModule),
    forwardRef(() => PageObjectsModule),
    forwardRef(() => NotebooksModule),
    forwardRef(() => SearchModule),
  ],
  controllers: [PageTemplatesController, PagesController, PageVersionsController],
  providers: [PagesService, PageVersionsService],
  exports: [PagesService, PageVersionsService],
})
export class PagesModule {}
