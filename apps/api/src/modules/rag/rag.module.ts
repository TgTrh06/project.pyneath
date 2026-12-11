import { Module } from '@nestjs/common';
import { API_CONFIG, type ApiConfig } from '../../platform/config/api-config';
import { DatabaseModule } from '../../platform/database/database.module';
import { RAG_ACCESS } from './application/rag.ports';
import { RagService } from './application/rag.service';
import { EnvChatLlmProvider } from './infrastructure/chat-llm.provider';
import { extractDocumentText } from './infrastructure/document-parser';
import { EnvEmbeddingProvider } from './infrastructure/embedding.provider';
import { DrizzleRagRepository } from './infrastructure/rag.repository';
import { RagController } from './presentation/rag.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [RagController],
  providers: [
    DrizzleRagRepository,
    {
      provide: RAG_ACCESS,
      inject: [DrizzleRagRepository, API_CONFIG],
      useFactory: (repo: DrizzleRagRepository, config: ApiConfig) =>
        new RagService(repo, new EnvEmbeddingProvider(config), new EnvChatLlmProvider(config), { extract: extractDocumentText }),
    },
  ],
  exports: [RAG_ACCESS],
})
export class RagModule {}
