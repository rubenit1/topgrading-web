'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { candidateKeys, createCandidate } from '@/lib/api/candidate';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { validateNationalId } from '@/lib/validation/nationalId';
import { Button, ErrorNote, Field, PageHeader, TextInput } from '@/components/ui/Ui';
import styles from './page.module.css';

type FormValues = {
  nationalId: string;
  fullName: string;
  email: string;
};

export default function NewCandidatePage() {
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
    <>
      <PageHeader
        title="Nuevo candidato"
        subtitle="Registrá a una persona en el banco de talento global de Assertive Selection sin inscribirla a una vacante en este momento."
        back={{ href: '/candidatos', label: 'Candidatos' }}
      />

      <section className={styles.formSection} aria-label="Formulario de registro">
        {result ? (
          <div className={styles.okState}>
            <p className={styles.ok} role="status">
              {result}
            </p>
            <div className={styles.formActions}>
              <Link href="/candidatos" className="button-secondary">
                Volver a la lista de candidatos
              </Link>
            </div>
          </div>
        ) : (
          <form method="post"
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
              {(field) => (
                <TextInput
                  {...field}
                  autoFocus
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="1234567890123"
                  {...register('nationalId', {
                    required: 'Escribí el DPI.',
                    validate: validateNationalId,
                  })}
                />
              )}
            </Field>

            <Field label="Nombre completo" error={errors.fullName?.message}>
              {(field) => (
                <TextInput
                  {...field}
                  autoComplete="off"
                  placeholder="Nombre y Apellidos"
                  {...register('fullName', { required: 'Escribí el nombre completo.' })}
                />
              )}
            </Field>

            <Field
              label="Correo electrónico"
              hint="Dirección donde recibirá la información de acceso."
              error={errors.email?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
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
              )}
            </Field>

            {failure && <ErrorNote>{failure}</ErrorNote>}

            <div className={styles.formActions}>
              <Link href="/candidatos">
                <Button type="button" variant="ghost">
                  Cancelar
                </Button>
              </Link>
              <Button type="submit" variant="primary" loading={create.isPending}>
                Registrar candidato
              </Button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
