'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { candidateKeys, createCandidate } from '@/lib/api/candidate';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { validateNationalId } from '@/lib/validation/nationalId';
import { Button, ErrorNote, Field, TextInput } from '@/components/ui/Ui';
import styles from './CreateCandidateModal.module.css';

type FormValues = {
  nationalId: string;
  fullName: string;
  email: string;
};

export function CreateCandidateModal({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>();

  const create = useMutation({
    mutationFn: createCandidate,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: candidateKeys.search('') });
      if (data.credentialsSent) {
        setResult('Candidato registrado en el banco de talentos y cuenta creada. Se le envió el acceso por correo.');
      } else {
        setResult('Esta persona ya estaba registrada en la base de datos.');
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('El DPI o el correo electrónico ya pertenece a otra persona registrada.');
        return;
      }
      setFailure('No se pudo registrar al candidato. Revisá los datos e intentá de nuevo.');
    },
  });

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 id="modal-title" className={styles.title}>
            Nuevo candidato en el banco de talentos
          </h2>
          <p className={styles.subtitle}>
            Registra a una persona en la base global de Assertive Selection sin asignarla a una vacante inmediatamente.
          </p>
        </div>

        <form
          className={styles.form}
          onSubmit={handleSubmit((values) => {
            setFailure(null);
            setResult(null);
            return create.mutateAsync(values);
          })}
        >
          <Field
            label="DPI"
            hint="13 dígitos, tal como aparece en el documento oficial."
            error={errors.nationalId?.message}
          >
            <TextInput
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              placeholder="1234567890123"
              {...register('nationalId', {
                required: 'Escribí el DPI.',
                validate: validateNationalId,
              })}
            />
          </Field>

          <Field label="Nombre completo" error={errors.fullName?.message}>
            <TextInput
              autoComplete="off"
              placeholder="Nombre y Apellidos"
              {...register('fullName', { required: 'Escribí el nombre completo.' })}
            />
          </Field>

          <Field
            label="Correo electrónico"
            hint="Dirección donde recibirá la información de acceso."
            error={errors.email?.message}
          >
            <TextInput
              type="email"
              autoComplete="off"
              placeholder="candidato@ejemplo.com"
              {...register('email', {
                required: 'Escribí el correo electrónico.',
                pattern: {
                  value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
                  message: 'Ese correo no tiene un formato válido.',
                },
              })}
            />
          </Field>

          {failure && <ErrorNote>{failure}</ErrorNote>}
          {result && (
            <p className={styles.ok} role="status">
              {result}
            </p>
          )}

          <div className={styles.actions}>
            <Button type="button" variant="ghost" onClick={onDone}>
              {result ? 'Listo' : 'Cancelar'}
            </Button>
            {!result && (
              <Button type="submit" variant="primary" loading={create.isPending}>
                Registrar candidato
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
