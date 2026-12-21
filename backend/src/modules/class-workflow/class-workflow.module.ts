import { Module } from '@nestjs/common';
import { ClassWorkflowController } from './class-workflow.controller';
import { ClassWorkflowService } from './class-workflow.service';

@Module({
  controllers: [ClassWorkflowController],
  providers: [ClassWorkflowService],
})
export class ClassWorkflowModule {}
