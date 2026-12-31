import { Global, Module } from '@nestjs/common';

import { CloudinaryService, MEDIA_STORAGE } from './cloudinary.service';

@Global()
@Module({
  providers: [
    CloudinaryService,
    {
      provide: MEDIA_STORAGE,
      useExisting: CloudinaryService,
    },
  ],
  exports: [CloudinaryService, MEDIA_STORAGE],
})
export class CloudinaryModule {}
