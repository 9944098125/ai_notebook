import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuthModule } from '../auth/auth.module';
import { PageObject, PageObjectSchema } from '../page-objects/schemas/page-object.schema';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import { UsersModule } from '../users/users.module';
import { HANDWRITING_RECOGNITION_ADAPTER } from './adapters/handwriting-recognition.adapter';
import { OpenRouterVisionHandwritingAdapter } from './adapters/vision-recognition.adapter';
import { HandwritingController } from './handwriting.controller';
import { HandwritingService } from './handwriting.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageObject.name, schema: PageObjectSchema },
    ]),
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
  ],
  controllers: [HandwritingController],
  providers: [
    HandwritingService,
    OpenRouterVisionHandwritingAdapter,
    {
      provide: HANDWRITING_RECOGNITION_ADAPTER,
      useExisting: OpenRouterVisionHandwritingAdapter,
    },
  ],
  exports: [HandwritingService],
})
export class HandwritingModule {}
