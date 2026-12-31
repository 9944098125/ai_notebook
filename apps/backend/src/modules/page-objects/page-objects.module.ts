import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import { SearchModule } from '../search/search.module';
import { UsersModule } from '../users/users.module';
import { PageObjectsController } from './page-objects.controller';
import { PageObjectsService } from './page-objects.service';
import { PageObject, PageObjectSchema } from './schemas/page-object.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PageObject.name, schema: PageObjectSchema },
      { name: NotebookPage.name, schema: NotebookPageSchema },
    ]),
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
    forwardRef(() => AssetsModule),
    forwardRef(() => SearchModule),
  ],
  controllers: [PageObjectsController],
  providers: [PageObjectsService],
  exports: [PageObjectsService],
})
export class PageObjectsModule {}
