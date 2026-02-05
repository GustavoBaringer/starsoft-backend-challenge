import { Global, Module } from '@nestjs/common';
import { MessagePublisherService } from './message-publisher.service';

@Global()
@Module({
  providers: [MessagePublisherService],
  exports: [MessagePublisherService],
})
export class MessageModule {}
