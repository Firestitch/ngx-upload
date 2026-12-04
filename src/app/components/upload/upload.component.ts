import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';

import { MatDialogRef, MatDialogClose, MatDialogContent } from '@angular/material/dialog';

import { interval, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { UploadFileStatus } from '../../enums/upload-file-status';

import { UploadFile } from './../../classes/file';
import { UploadService } from './../../services';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { NgClass } from '@angular/common';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatTooltip } from '@angular/material/tooltip';
import { FsCommonModule } from '@firestitch/common';
import { FsDateModule } from '@firestitch/date';

@Component({
    selector: 'fs-component',
    templateUrl: './upload.component.html',
    styleUrls: ['./upload.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: true,
    imports: [
        MatIconButton,
        MatDialogClose,
        MatIcon,
        CdkScrollable,
        MatDialogContent,
        NgClass,
        MatProgressSpinner,
        FsDateModule,
        FsCommonModule,
        MatTooltip,
    ],
})
export class FsUploadComponent implements OnDestroy, OnInit {
  private _dialogRef = inject<MatDialogRef<FsUploadComponent>>(MatDialogRef);
  private _uploadService = inject(UploadService);
  private _cdRef = inject(ChangeDetectorRef);


  public files: UploadFile[] = [];
  public failed = 0;
  public uploaded = 0;
  public processing = 0;
  public cancelled = 0;
  public uploading = 0;
  public queued = 0;
  public remainingSeconds: number;
  public closingPercent = 0;
  public closingSeconds = null;
  public remainingBytes = 0;
  public bytesPerSecond = 0;
  public UploadFileStatus = UploadFileStatus;

  private _destroy$ = new Subject<void>();
 
  public ngOnInit(): void {
    this._uploadService.removeCompletedFiles();
    this._addFiles(this._uploadService.files);

    this._uploadService.filesAdded$
      .pipe(
        takeUntil(this._destroy$),
      )
      .subscribe((files) => {
        this._addFiles(files);        
        this._cdRef.markForCheck();
      });

    interval(1000)
      .pipe(
        takeUntil(this._destroy$),
      )
      .subscribe(() => {
        if (this.uploading) {
          this._calcRemaning();
        }

        if (!this.running) {
          this.closingSeconds--;

          if (this.closingSeconds <= 0) {
            this._clearClosing();
            this._dialogRef.close();
          }
        }

        this._cdRef.markForCheck();
      });
  }

  public cancel(file) {
    file.cancel();
    this._update();
    this._cdRef.markForCheck();
  }

  public get running() {
    return this.uploading || this.processing || this.queued;
  }

  public ngOnDestroy() {
    this._destroy$.next(null);
    this._destroy$.complete();
  }

  private _addFiles(files: UploadFile[]) {
    this.files = [
      ...this.files,
      ...files,
    ];

    this._clearClosing();
    files.forEach((file: UploadFile) => {
      this._processFile(file);
    });
  }

  private _calcRemaning() {
    const files = this.files
      .filter((file) => file.status === UploadFileStatus.Uploading || file.status === UploadFileStatus.Queued);

    this.remainingBytes = files
      .reduce((total, file) => total + Math.max(file.file.size - file.loaded, 0), 0);

    this.bytesPerSecond = files
      .filter((file) => file.status === UploadFileStatus.Uploading)
      .reduce((total, file) => total + file.bytesPerSecond, 0);

    this.remainingSeconds = this.bytesPerSecond ?
      Math.floor(this.remainingBytes / this.bytesPerSecond) : 0;
  }

  private _processFile(file: UploadFile) {
    file.status$
      .pipe(
        takeUntil(this._destroy$),
      )
      .subscribe(() => {
        this._update();
        this._cdRef.markForCheck();
      });
  }

  private _update() {
    let uploading = 0;
    let uploaded = 0;
    let processing = 0;
    let failed = 0;
    let cancelled = 0;
    let queued = 0;
    this.closingSeconds = null;

    this.files
      .forEach((file: UploadFile) => {
        switch (file.status) {
          case UploadFileStatus.Uploading:
            uploading++;
            break;
          case UploadFileStatus.Processing:
            processing++;
            break;
          case UploadFileStatus.Uploaded:
            uploaded++;
            break;
          case UploadFileStatus.Cancelled:
            cancelled++;
            break;
          case UploadFileStatus.Failed:
            failed++;
            break;
          case UploadFileStatus.Queued:
            queued++;
            break;
        }
      });

    this.uploading = uploading;
    this.uploaded = uploaded;
    this.processing = processing;
    this.failed = failed;
    this.cancelled = cancelled;
    this.queued = queued;

    if (!this.running) {
      this._startClosing();
      this.remainingSeconds = 0;
    }
  }

  private _clearClosing() {
    this.closingSeconds = null;
  }

  private _startClosing() {
    const lastFile = this.files[this.files.length - 1];
    this.closingSeconds = lastFile?.status === UploadFileStatus.Failed ?
      20 : 0;
  }
}
