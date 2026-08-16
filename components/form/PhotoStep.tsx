/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Camera, Trash2, Upload } from 'lucide-react';
import { uploadPhoto, deletePhoto, formPhotoUrl } from '@/lib/api/form';
import { Button, ErrorNote } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function PhotoStep({
  applicationId,
  hasPhoto,
  photoUrl,
  onSaved,
  onBack,
  onNext,
}: {
  applicationId: number;
  hasPhoto: boolean;
  photoUrl?: string | null;
  onSaved: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentPhotoUrl, setCurrentPhotoUrl] = useState<string | null>(photoUrl ?? null);

  React.useEffect(() => {
    if (photoUrl) {
      setCurrentPhotoUrl(photoUrl);
    }
  }, [photoUrl]);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      return uploadPhoto(applicationId, file);
    },
    onSuccess: (data) => {
      setError(null);
      if (data?.photoUrl) {
        setCurrentPhotoUrl(data.photoUrl);
      }
      onSaved();
    },
    onError: (err: unknown) => {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir la fotografía. Verifique que sea una imagen válida en formato JPEG o PNG.',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return deletePhoto(applicationId);
    },
    onSuccess: () => {
      setError(null);
      setCurrentPhotoUrl(null);
      onSaved();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la fotografía.');
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('La fotografía excede el tamaño máximo permitido de 10 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Solo se admiten fotografías en formato JPEG o PNG.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setError(null);
    uploadMutation.mutate(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isWorking = uploadMutation.isPending || deleteMutation.isPending;

  const previewSrc = currentPhotoUrl ?? formPhotoUrl(applicationId);

  return (
    <section className={styles.step} aria-labelledby="photo-title">
      <h1 id="photo-title" className={styles.stepTitle}>
        Fotografía (opcional)
      </h1>
      <p className={styles.stepLead}>
        Si lo desea, puede adjuntar una fotografía suya reciente para que la reclutadora pueda identificarlo en las entrevistas.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        style={{ display: 'none' }}
        onChange={handleFileChange}
        disabled={isWorking}
        aria-label="Seleccionar fotografía"
      />

      {hasPhoto ? (
        <div className={styles.photoContainer}>
          <div className={styles.photoPreviewWrapper}>
            <img
              src={previewSrc}
              alt="Su fotografía adjunta"
              className={styles.photoPreview}
              onError={() => {
                console.error(`Error al cargar vista previa de fotografía para postulación ${applicationId}`);
              }}
            />
          </div>
          <div className={styles.photoActions}>
            <Button
              type="button"
              disabled={isWorking}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={16} aria-hidden />
              Cambiar fotografía
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isWorking}
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              <Trash2 size={16} aria-hidden />
              Eliminar
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.photoUploadBox}>
          <div className={styles.photoUploadIcon}>
            <Camera size={36} aria-hidden />
          </div>
          <p className={styles.photoUploadPrompt}>
            Adjunte una imagen en formato JPG o PNG (máximo 10 MB).
          </p>
          <Button
            type="button"
            disabled={isWorking}
            loading={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} aria-hidden />
            Seleccionar fotografía
          </Button>
        </div>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className={styles.actions}>
        <Button type="button" onClick={onBack} disabled={isWorking}>
          Atrás
        </Button>
        <Button
          type="button"
          variant="primary"
          className={styles.grow}
          onClick={onNext}
          disabled={isWorking}
        >
          {hasPhoto ? 'Continuar' : 'Continuar sin foto'}
        </Button>
      </div>

      <p className={styles.stepNote}>
        Este paso es completamente opcional. Puede continuar en cualquier momento sin adjuntar fotografía.
      </p>
    </section>
  );
}
