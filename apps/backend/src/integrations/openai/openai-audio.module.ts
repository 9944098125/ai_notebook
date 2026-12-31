import { Module } from '@nestjs/common';

import { OpenAiAudioService } from './openai-audio.service';

@Module({
  providers: [OpenAiAudioService],
  exports: [OpenAiAudioService],
})
export class OpenAiAudioModule {}
