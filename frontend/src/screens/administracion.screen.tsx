import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  createAdminCollaborator,
  deactivateAdminCollaborator,
  fetchAdminCollaborators,
  reactivateAdminCollaborator,
  updateAdminCollaborator,
} from '../api/client';
import {
  PILOT_ROLES,
  canChoosePilotRole,
  formatRoleLabel,
  type AdminCollaborator,
  type CollaboratorForm,
  type CreateCollaboratorForm,
} from '../features/administration/model';

interface Props {
  token: string;
  isOnline: boolean;
  currentEmployeeNumber: string;
}

const PAGE_SIZE = 10;

const showConfirmation: typeof Alert.alert = (title, message, buttons, options) => {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons, options);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  if (!buttons?.length) {
    globalThis.alert(text);
    return;
  }
  const selected = globalThis.confirm(text)
    ? buttons.find((button) => button.style !== 'cancel')
    : buttons.find((button) => button.style === 'cancel');
  selected?.onPress?.();
};

const emptyForm = (): CreateCollaboratorForm => ({
  employeeNumber: '',
  name: '',
  email: '',
  position: '',
  area: '',
  role: 'colaborador',
  temporaryPassword: '',
});

export default function AdministracionScreen({
  token,
  isOnline,
  currentEmployeeNumber,
}: Props) {
  const [items, setItems] = useState<AdminCollaborator[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<AdminCollaborator | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateCollaboratorForm>(emptyForm);
  const requestId = useRef(0);
  const mounted = useRef(false);
  const sessionVersion = useRef(0);
  const formRef = useRef(form);
  const editingRef = useRef(editing);

  useEffect(() => {
    formRef.current = form;
    editingRef.current = editing;
  }, [form, editing]);

  const loadPage = useCallback(async (requestedPage: number) => {
    const request = ++requestId.current;
    setItems([]);
    setTotal(0);
    setError('');

    if (!isOnline) {
      setLoading(false);
      setError('La administración requiere conexión con el servidor.');
      return;
    }

    setLoading(true);

    try {
      const result = await fetchAdminCollaborators(
        token,
        requestedPage,
        PAGE_SIZE,
      );

      if (!mounted.current || request !== requestId.current) return;

      setItems(result.items);
      setPage(result.page);
      setTotal(result.total);
    } catch (failure) {
      if (!mounted.current || request !== requestId.current) return;

      setError(
        failure instanceof Error
          ? failure.message
          : 'No fue posible cargar colaboradores.',
      );
    } finally {
      if (mounted.current && request === requestId.current) {
        setLoading(false);
      }
    }
  }, [token, isOnline]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setPage(1);
      setItems([]);
      setTotal(0);
      setEditing(null);
      setShowForm(false);
      setForm(emptyForm());
      setSaving(false);
      setError('');
      setMessage('');
      void loadPage(1);
    });
    return () => {
      active = false;
      mounted.current = false;
      requestId.current += 1;
      sessionVersion.current += 1;
    };
  }, [loadPage]);

  const updateField = (
    field: keyof CreateCollaboratorForm,
    value: string,
  ) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const startEdit = (item: AdminCollaborator) => {
    setEditing(item);
    setForm({
      employeeNumber: item.employeeNumber,
      name: item.name,
      email: item.email ?? '',
      position: item.position ?? '',
      area: item.area ?? '',
      role: item.role,
      temporaryPassword: '',
    });
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const save = async () => {
    if (!isOnline || saving) return;

    const version = sessionVersion.current;
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const payload: CollaboratorForm = {
        name: form.name,
        email: form.email,
        position: form.position,
        area: form.area,
        role: form.role,
      };

      if (editing) {
        await updateAdminCollaborator(token, editing.id, payload);
      } else {
        await createAdminCollaborator(token, form);
      }

      if (!mounted.current || version !== sessionVersion.current) return;

      setForm(emptyForm());
      setEditing(null);
      setShowForm(false);
      setMessage('Los cambios se guardaron correctamente.');
      await loadPage(1);
    } catch (failure) {
      if (!mounted.current || version !== sessionVersion.current) return;

      setError(
        failure instanceof Error
          ? failure.message
          : 'No fue posible guardar los cambios.',
      );
    } finally {
      if (mounted.current && version === sessionVersion.current) {
        setSaving(false);
      }
    }
  };

  const confirmSave = () => {
    if (!isOnline || saving) return;

    if (!editing || editing.role === form.role) {
      void save();
      return;
    }

    const version = sessionVersion.current;
    const confirmedForm = JSON.stringify(form);
    const confirmedCollaboratorId = editing.id;
    const isOwnAccount =
      editing.employeeNumber.toUpperCase() ===
      currentEmployeeNumber.toUpperCase();

    const warning = isOwnAccount
      ? 'Estás cambiando los permisos de tu propia cuenta. Podrías perder acceso a Administración.'
      : 'El colaborador obtendrá o perderá permisos según el nuevo rol.';

    showConfirmation(
      'Confirmar cambio de permisos',
      `Cambiar el rol de ${editing.name} de ${formatRoleLabel(editing.role)} a ${formatRoleLabel(form.role)}.\n\n${warning}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar cambio',
          onPress: () => {
            if (
              mounted.current &&
              version === sessionVersion.current &&
              isOnline &&
              !saving &&
              editingRef.current?.id === confirmedCollaboratorId &&
              JSON.stringify(formRef.current) === confirmedForm
            ) {
              void save();
            }
          },
        },
      ],
    );
  };

  const changeStatus = (item: AdminCollaborator) => {
    const version = sessionVersion.current;
    const active = item.active && item.userActive;
    const action = active ? 'desactivar' : 'reactivar';

    if (
      active &&
      item.employeeNumber.toUpperCase() ===
        currentEmployeeNumber.toUpperCase()
    ) {
      showConfirmation(
        'Acción bloqueada',
        'No puedes desactivar tu propia cuenta administrativa.',
      );
      return;
    }

    showConfirmation(
      `Confirmar ${action}`,
      `¿Deseas ${action} la cuenta de ${item.name}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: active ? 'Desactivar' : 'Reactivar',
          style: active ? 'destructive' : 'default',
          onPress: () => {
            void (async () => {
              if (
                !isOnline ||
                saving ||
                !mounted.current ||
                version !== sessionVersion.current
              ) return;

              setSaving(true);
              setError('');
              setMessage('');

              try {
                if (active) {
                  await deactivateAdminCollaborator(token, item.id);
                } else {
                  await reactivateAdminCollaborator(token, item.id);
                }

                if (!mounted.current || version !== sessionVersion.current) {
                  return;
                }

                setMessage('Estado de la cuenta actualizado.');
                await loadPage(page);
              } catch (failure) {
                if (!mounted.current || version !== sessionVersion.current) {
                  return;
                }

                setError(
                  failure instanceof Error
                    ? failure.message
                    : 'No fue posible cambiar el estado.',
                );
              } finally {
                if (mounted.current && version === sessionVersion.current) {
                  setSaving(false);
                }
              }
            })();
          },
        },
      ],
    );
  };

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Administración</Text>
      <Text style={styles.description}>
        Gestión de colaboradores. Las altas y modificaciones requieren
        permisos de Administrador.
      </Text>

      <Text style={styles.secondary}>
        {isOnline ? 'Conexión disponible' : 'Sin conexión'}
      </Text>

      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.button}
          disabled={!isOnline || saving}
          onPress={startCreate}
        >
          <Text style={styles.buttonText}>Nuevo colaborador</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          disabled={!isOnline || loading || saving}
          onPress={() => void loadPage(page)}
        >
          <Text style={styles.buttonText}>Actualizar</Text>
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator size="large" color="#7A0010" />}

      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!message && <Text style={styles.success}>{message}</Text>}

      {showForm && (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>
            {editing ? 'Editar colaborador' : 'Nuevo colaborador'}
          </Text>

          {!editing && (
            <TextInput
              style={styles.input}
              placeholder="Número de empleado"
              value={form.employeeNumber}
              onChangeText={(value) => updateField('employeeNumber', value)}
              autoCapitalize="characters"
              editable={!saving}
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Nombre completo"
            value={form.name}
            onChangeText={(value) => updateField('name', value)}
            editable={!saving}
          />

          <TextInput
            style={styles.input}
            placeholder="Correo electrónico (opcional)"
            value={form.email}
            onChangeText={(value) => updateField('email', value)}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={!saving}
          />

          <TextInput
            style={styles.input}
            placeholder="Puesto (opcional)"
            value={form.position}
            onChangeText={(value) => updateField('position', value)}
            editable={!saving}
          />

          <TextInput
            style={styles.input}
            placeholder="Área (opcional)"
            value={form.area}
            onChangeText={(value) => updateField('area', value)}
            editable={!saving}
          />

          <Text style={styles.label}>Perfil</Text>

          {canChoosePilotRole(form.role) ? (
            <View style={styles.roleRow}>
              {PILOT_ROLES.map((role) => (
                <TouchableOpacity
                  key={role.value}
                  style={[
                    styles.roleButton,
                    form.role === role.value && styles.roleSelected,
                  ]}
                  disabled={saving}
                  onPress={() => updateField('role', role.value)}
                >
                  <Text
                    style={[
                      styles.roleText,
                      form.role === role.value && styles.roleSelectedText,
                    ]}
                  >
                    {role.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={styles.secondary}>
              Rol heredado: {form.role}. Se conservará si guardas
              sin cambiarlo.
            </Text>
          )}

          {!editing && (
            <TextInput
              style={styles.input}
              placeholder="Contraseña temporal (12-128 caracteres)"
              value={form.temporaryPassword}
              onChangeText={(value) =>
                updateField('temporaryPassword', value)
              }
              secureTextEntry
              autoCapitalize="none"
              editable={!saving}
            />
          )}

          <View style={styles.toolbar}>
            <TouchableOpacity
              style={styles.button}
              disabled={!isOnline || saving}
              onPress={confirmSave}
            >
              <Text style={styles.buttonText}>
                {saving ? 'Guardando...' : 'Guardar'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              disabled={saving}
              onPress={() => {
                setShowForm(false);
                setEditing(null);
                setForm(emptyForm());
              }}
            >
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {!loading && items.length === 0 && !error && (
        <Text style={styles.secondary}>
          No hay colaboradores para mostrar.
        </Text>
      )}

      {items.map((item) => {
        const active = item.active && item.userActive;

        return (
          <View key={item.id} style={styles.card}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.secondary}>
              Empleado: {item.employeeNumber}
            </Text>
            <Text style={styles.secondary}>
              Rol: {formatRoleLabel(item.role)}
            </Text>
            <Text style={styles.secondary}>
              {active ? 'Cuenta activa' : 'Cuenta inactiva'}
            </Text>

            <View style={styles.toolbar}>
              <TouchableOpacity
                style={styles.button}
                disabled={!isOnline || saving}
                onPress={() => startEdit(item)}
              >
                <Text style={styles.buttonText}>Editar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={active ? styles.dangerButton : styles.button}
                disabled={!isOnline || saving}
                onPress={() => changeStatus(item)}
              >
                <Text style={styles.buttonText}>
                  {active ? 'Desactivar' : 'Reactivar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}

      <View style={styles.pagination}>
        <TouchableOpacity
          style={styles.button}
          disabled={page <= 1 || loading || saving || !isOnline}
          onPress={() => void loadPage(page - 1)}
        >
          <Text style={styles.buttonText}>Anterior</Text>
        </TouchableOpacity>

        <Text style={styles.secondary}>{page} / {lastPage}</Text>

        <TouchableOpacity
          style={styles.button}
          disabled={page >= lastPage || loading || saving || !isOnline}
          onPress={() => void loadPage(page + 1)}
        >
          <Text style={styles.buttonText}>Siguiente</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#7A0010',
    marginBottom: 10,
  },
  description: { color: '#444', marginBottom: 12 },
  secondary: { color: '#666', fontSize: 13, marginTop: 4 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 12,
  },
  button: {
    backgroundColor: '#7A0010',
    padding: 11,
    borderRadius: 9,
    alignItems: 'center',
  },
  buttonText: { color: '#FFF', fontWeight: '600' },
  cancelButton: {
    borderWidth: 1,
    borderColor: '#999',
    padding: 11,
    borderRadius: 9,
  },
  cancelText: { color: '#444', fontWeight: '600' },
  dangerButton: {
    backgroundColor: '#A00020',
    padding: 11,
    borderRadius: 9,
  },
  error: { color: '#A00020', marginVertical: 12 },
  success: { color: '#176B35', marginVertical: 12 },
  formCard: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 12,
    padding: 14,
    marginVertical: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#7A0010',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CCC',
    borderRadius: 8,
    padding: 11,
    marginBottom: 10,
    backgroundColor: '#FFF',
  },
  label: { fontWeight: '600', marginBottom: 8, color: '#444' },
  roleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  roleButton: {
    borderWidth: 1,
    borderColor: '#7A0010',
    borderRadius: 8,
    padding: 10,
  },
  roleSelected: { backgroundColor: '#7A0010' },
  roleText: { color: '#7A0010' },
  roleSelectedText: { color: '#FFF' },
  card: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  name: { fontWeight: '700', fontSize: 16, color: '#333' },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
});