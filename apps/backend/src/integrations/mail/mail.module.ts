import { Global, Module } from '@nestjs/common';

import { MAIL_SENDER, MailService } from './mail.service';

@Global()
@Module({
  providers: [
    MailService,
    {
      provide: MAIL_SENDER,
      useExisting: MailService,
    },
  ],
  exports: [MailService, MAIL_SENDER],
})
export class MailModule {}
