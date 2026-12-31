import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ReusableBlocksController } from './reusable-blocks.controller';
import { ReusableBlocksService } from './reusable-blocks.service';
import { ReusableBlock, ReusableBlockSchema } from './schemas/reusable-block.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ReusableBlock.name, schema: ReusableBlockSchema }]),
    UsersModule,
    AuthModule,
    forwardRef(() => AssetsModule),
  ],
  controllers: [ReusableBlocksController],
  providers: [ReusableBlocksService],
  exports: [ReusableBlocksService],
})
export class ReusableBlocksModule {}
