import { Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { SmartUploadService } from '../application/smart-upload.service';
@Injectable()
export class SmartUploadWorker implements OnModuleInit, OnApplicationShutdown {
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;
  private stopping = false;
  private active?: Promise<void>;
  private lastCleanup = 0;
  constructor(private readonly uploads: SmartUploadService) {
  }
  onModuleInit() {
    this.timer = setInterval(() => {
      if (!this.busy && !this.stopping) {
        this.active = this.tick();
      }
    }, 2000);
    this.timer.unref();
  }
  private async tick() {
    this.busy = true;
    try {
      for (let i = 0; i < 5 && !this.stopping; i++) {
        if (!await this.uploads.work())
          break;
      }
      if (Date.now() - this.lastCleanup > 60000) {
        await this.uploads.cleanup();
        this.lastCleanup = Date.now();
      }
    }
    catch {
    }
    finally {
      this.busy = false;
    }
  }
  async onApplicationShutdown() {
    this.stopping = true;
    if (this.timer)
      clearInterval(this.timer);
    await this.active;
  }
}
