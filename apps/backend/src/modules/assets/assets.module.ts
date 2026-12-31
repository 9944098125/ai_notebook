import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AssetsCleanupJob } from '../../jobs/assets-cleanup.job';
import { AuthModule } from '../auth/auth.module';
import { NotebooksModule } from '../notebooks/notebooks.module';
import { Notebook, NotebookSchema } from '../notebooks/schemas/notebook.schema';
import { PageObject, PageObjectSchema } from '../page-objects/schemas/page-object.schema';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import {
  ReusableBlock,
  ReusableBlockSchema,
} from '../reusable-blocks/schemas/reusable-block.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { UsersModule } from '../users/users.module';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { Asset, AssetSchema } from './schemas/asset.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Asset.name, schema: AssetSchema },
      { name: User.name, schema: UserSchema },
      { name: Notebook.name, schema: NotebookSchema },
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageObject.name, schema: PageObjectSchema },
      { name: ReusableBlock.name, schema: ReusableBlockSchema },
    ]),
    forwardRef(() => AuthModule),
    forwardRef(() => UsersModule),
    forwardRef(() => NotebooksModule),
  ],
  controllers: [AssetsController],
  providers: [AssetsService, AssetsCleanupJob],
  exports: [AssetsService],
})
export class AssetsModule {}
