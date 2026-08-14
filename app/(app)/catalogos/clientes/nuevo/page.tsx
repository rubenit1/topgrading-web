'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { createClient, type ClientInput } from '@/lib/api/catalog';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Button, ErrorNote, Field, PageHeader, TextInput } from '@/components/ui/Ui';
import styles from './page.module.css';

export default function NewClientPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ClientInput>();

  const create = useMutation({
    mutationFn: (body: ClientInput) => createClient(body),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['client'] });
      router.push(`/catalogos/clientes/${data.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Ya existe una empresa registrada con ese nombre o NIT.');
        return;
      }
      setFailure('No se pudo crear la empresa cliente. Revisá los datos e intentá de nuevo.');
    },
  });

  const onSubmit = handleSubmit((data) => {
    setFailure(null);
    create.mutate({
      name: data.name.trim(),
      nit: data.nit?.trim() || null,
      contactName: data.contactName?.trim() || null,
      contactPhone1: data.contactPhone1?.trim() || null,
      contactPhone2: data.contactPhone2?.trim() || null,
      email: data.email?.trim() || null,
    });
  });

  return (
    <>
      <PageHeader
        title="Nueva empresa cliente"
        subtitle="Registrá una empresa contratante para asociarle procesos de selección."
        back={{ href: '/catalogos?tab=clientes', label: 'Empresas cliente' }}
      />

      <section className={styles.formSection} aria-label="Formulario de registro de cliente">
        {failure && <ErrorNote>{failure}</ErrorNote>}

        <form method="post" onSubmit={onSubmit} className={styles.form} noValidate>
          <Field
            label="Nombre de la empresa"
            error={errors.name?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                {...register('name', {
                  required: 'El nombre de la empresa es obligatorio.',
                  maxLength: { value: 200, message: 'Máximo 200 caracteres.' },
                })}
                placeholder="Ej. Corporación Castillo Hermanos"
                autoFocus
              />
            )}
          </Field>

          <Field
            label="NIT"
            hint="Opcional. Número de Identificación Tributaria (ej. 12345678-9)"
            error={errors.nit?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                {...register('nit', {
                  maxLength: { value: 15, message: 'Máximo 15 caracteres.' },
                  pattern: {
                    value: /^[0-9]+(-?[0-9Kk])?$/,
                    message: 'Formato de NIT inválido.',
                  },
                })}
                placeholder="Ej. 12345678-9"
              />
            )}
          </Field>

          <Field
            label="Persona de contacto"
            hint="Opcional. Nombre del enlace o persona de RRHH"
            error={errors.contactName?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                {...register('contactName', {
                  maxLength: { value: 200, message: 'Máximo 200 caracteres.' },
                })}
                placeholder="Ej. Licda. Sofía Morales"
              />
            )}
          </Field>

          <Field
            label="Teléfono principal"
            hint="Opcional. Incluye código de país si aplica (ej. +502 2333-4455)"
            error={errors.contactPhone1?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                type="tel"
                {...register('contactPhone1', {
                  maxLength: { value: 20, message: 'Máximo 20 caracteres.' },
                })}
                placeholder="+502 2333-4455"
              />
            )}
          </Field>

          <Field
            label="Teléfono secundario"
            hint="Opcional"
            error={errors.contactPhone2?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                type="tel"
                {...register('contactPhone2', {
                  maxLength: { value: 20, message: 'Máximo 20 caracteres.' },
                })}
                placeholder="+502 5555-6677"
              />
            )}
          </Field>

          <Field
            label="Correo electrónico"
            hint="Opcional"
            error={errors.email?.message}
          >
            {(props) => (
              <TextInput
                {...props}
                type="email"
                {...register('email', {
                  maxLength: { value: 254, message: 'Máximo 254 caracteres.' },
                })}
                placeholder="contacto@empresa.gt"
              />
            )}
          </Field>

          <div className={styles.formActions}>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Guardar empresa cliente
            </Button>
            <Link href="/catalogos?tab=clientes">
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </Link>
          </div>
        </form>
      </section>
    </>
  );
}
