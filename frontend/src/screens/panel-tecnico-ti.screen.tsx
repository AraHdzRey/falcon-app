import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  createAdminComplaintCategory,
  fetchAdminComplaintCategories,
  updateAdminComplaintCategory,
  type AdminComplaintCategory,
} from '../api/client';
import { COLORS } from '../constants/colors';
import { formatRoleLabel } from '../features/administration/model';
import SoporteTiScreen from './soporte-ti.screen';

interface CatalogSectionProps {
  categories: AdminComplaintCategory[];
  loading: boolean;
  saving: boolean;
  isOnline: boolean;
  codeInput: string;
  nameInput: string;
  editingId: number | null;
  editingName: string;
  error: string;
  message: string;
  onChangeCode: (value: string) => void;
  onChangeName: (value: string) => void;
  onCreate: () => void;
  onRefresh: () => void;
  onStartEdit: (item: AdminComplaintCategory) => void;
  onChangeEditingName: (value: string) => void;
  onSaveEdit: (item: AdminComplaintCategory) => void;
  onCancelEdit: () => void;
  onToggleActive: (item: AdminComplaintCategory) => void;
}

/** Sección pura del catálogo en caliente de Falcón te escucha para Panel Técnico TI. */
export function CatalogosPanel({
  categories,
  loading,
  saving,
  isOnline,
  codeInput,
  nameInput,
  editingId,
  editingName,
  error,
  message,
  onChangeCode,
  onChangeName,
  onCreate,
  onRefresh,
  onStartEdit,
  onChangeEditingName,
  onSaveEdit,
  onCancelEdit,
  onToggleActive,
}: CatalogSectionProps) {
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Catálogos de Falcón te escucha</Text>
        <TouchableOpacity
          disabled={loading || saving || !isOnline}
          onPress={onRefresh}
          accessibilityRole="button"
          accessibilityLabel="Actualizar catálogo"
        >
          <Text style={styles.link}>Actualizar</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.help}>
        Crea categorías nuevas o activa/desactiva las existentes sin reiniciar el servicio.
      </Text>

      <View style={styles.formBox}>
        <Text style={styles.label}>Nueva categoría</Text>
        <TextInput
          style={styles.input}
          value={codeInput}
          onChangeText={(value) => onChangeCode(value.toUpperCase())}
          placeholder="Código (ej. SEGURIDAD_HIGIENE)"
          placeholderTextColor={COLORS.textSecondary}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={40}
          editable={!saving}
          accessibilityLabel="Código de categoría"
        />
        <TextInput
          style={styles.input}
          value={nameInput}
          onChangeText={onChangeName}
          placeholder="Nombre visible (ej. Seguridad e higiene)"
          placeholderTextColor={COLORS.textSecondary}
          maxLength={120}
          editable={!saving}
          accessibilityLabel="Nombre de categoría"
        />
        <TouchableOpacity
          style={[styles.primaryButton, (!isOnline || saving) && styles.disabled]}
          disabled={!isOnline || saving}
          onPress={onCreate}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>
            {saving ? 'Guardando...' : 'Crear categoría'}
          </Text>
        </TouchableOpacity>
      </View>

      {!!message && <Text style={styles.success}>{message}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}

      {loading && (
        <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} />
      )}

      {!loading && categories.length === 0 && (
        <Text style={styles.help}>No hay categorías registradas.</Text>
      )}

      <View style={styles.list}>
        {categories.map((item) => {
          const isEditing = editingId === item.id;
          return (
            <View key={item.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemCode}>{item.code}</Text>
                  <Text style={styles.itemName}>{item.name}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    item.active ? styles.statusActive : styles.statusInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      item.active ? styles.statusActiveText : styles.statusInactiveText,
                    ]}
                  >
                    {item.active ? 'Activa' : 'Inactiva'}
                  </Text>
                </View>
              </View>

              {isEditing ? (
                <View style={styles.editRow}>
                  <TextInput
                    style={styles.input}
                    value={editingName}
                    onChangeText={onChangeEditingName}
                    placeholder="Nombre de categoría"
                    maxLength={120}
                    editable={!saving}
                  />
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={[styles.smallButton, (!isOnline || saving) && styles.disabled]}
                      disabled={!isOnline || saving}
                      onPress={() => onSaveEdit(item)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.smallButtonText}>Guardar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondarySmallButton}
                      disabled={saving}
                      onPress={onCancelEdit}
                      accessibilityRole="button"
                    >
                      <Text style={styles.secondarySmallText}>Cancelar</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.secondarySmallButton, (!isOnline || saving) && styles.disabled]}
                    disabled={!isOnline || saving}
                    onPress={() => onStartEdit(item)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.secondarySmallText}>Renombrar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      item.active ? styles.deactivateButton : styles.activateButton,
                      (!isOnline || saving) && styles.disabled,
                    ]}
                    disabled={!isOnline || saving}
                    onPress={() => onToggleActive(item)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.smallButtonText}>
                      {item.active ? 'Desactivar' : 'Activar'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface Props {
  token: string;
  isOnline: boolean;
}

export default function PanelTecnicoTiScreen({ token, isOnline }: Props) {
  const [categories, setCategories] = useState<AdminComplaintCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [auditRefreshSignal, setAuditRefreshSignal] = useState(0);

  const loadCategories = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      setError('La gestión de catálogos requiere conexión con el servidor.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const items = await fetchAdminComplaintCategories(token);
      setCategories(items);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No fue posible cargar el catálogo.',
      );
    } finally {
      setLoading(false);
    }
  }, [isOnline, token]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadCategories();
    });
    return () => {
      active = false;
    };
  }, [loadCategories]);

  const handleCreate = async () => {
    if (!isOnline || saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const created = await createAdminComplaintCategory(token, {
        code: codeInput,
        name: nameInput,
      });
      setCategories((prev) => [...prev, created]);
      setCodeInput('');
      setNameInput('');
      setMessage(`Categoría ${created.code} creada y habilitada.`);
      setAuditRefreshSignal((n) => n + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo crear la categoría.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (item: AdminComplaintCategory) => {
    if (!isOnline || saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const updated = await updateAdminComplaintCategory(token, item.id, {
        name: editingName,
      });
      setCategories((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setEditingId(null);
      setEditingName('');
      setMessage(`Categoría ${updated.code} actualizada.`);
      setAuditRefreshSignal((n) => n + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo actualizar la categoría.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: AdminComplaintCategory) => {
    if (!isOnline || saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const updated = await updateAdminComplaintCategory(token, item.id, {
        active: !item.active,
      });
      setCategories((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setMessage(
        `Categoría ${updated.code} ${updated.active ? 'activada' : 'desactivada'}.`,
      );
      setAuditRefreshSignal((n) => n + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo cambiar el estado de la categoría.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Panel Técnico TI</Text>
        <Text style={styles.rolePill}>Rol: {formatRoleLabel('auditor')}</Text>
        <Text style={styles.help}>
          Administración técnica de catálogos de Falcón te escucha y bitácora técnica (sin acceso a denuncias ni identidad de remitentes).
        </Text>
      </View>

      <CatalogosPanel
        categories={categories}
        loading={loading}
        saving={saving}
        isOnline={isOnline}
        codeInput={codeInput}
        nameInput={nameInput}
        editingId={editingId}
        editingName={editingName}
        error={error}
        message={message}
        onChangeCode={setCodeInput}
        onChangeName={setNameInput}
        onCreate={() => void handleCreate()}
        onRefresh={() => void loadCategories()}
        onStartEdit={(item) => {
          setEditingId(item.id);
          setEditingName(item.name);
        }}
        onChangeEditingName={setEditingName}
        onSaveEdit={(item) => void handleSaveEdit(item)}
        onCancelEdit={() => {
          setEditingId(null);
          setEditingName('');
        }}
        onToggleActive={(item) => void handleToggleActive(item)}
      />

      <View style={styles.sectionCard}>
        <SoporteTiScreen
          token={token}
          isOnline={isOnline}
          refreshSignal={auditRefreshSignal}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16, paddingBottom: 24 },
  banner: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  bannerTitle: { color: COLORS.primaryDark, fontSize: 22, fontWeight: '800' },
  rolePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FDECEA',
    color: COLORS.primaryDark,
    fontSize: 12,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800', flex: 1 },
  link: { color: COLORS.primaryDark, fontWeight: '700', fontSize: 13 },
  help: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  formBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 13,
  },
  primaryButton: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryButtonText: { color: COLORS.background, fontWeight: '700', fontSize: 13 },
  success: { color: COLORS.success, fontSize: 12, fontWeight: '600' },
  error: { color: COLORS.error, fontSize: 12, fontWeight: '600' },
  loader: { marginVertical: 10 },
  list: { gap: 10 },
  itemCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    padding: 12,
    gap: 8,
    backgroundColor: COLORS.background,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemInfo: { flex: 1, gap: 2 },
  itemCode: { color: COLORS.primaryDark, fontSize: 12, fontWeight: '800' },
  itemName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusActive: { backgroundColor: '#E8F5E9', borderColor: COLORS.success },
  statusInactive: { backgroundColor: COLORS.surface, borderColor: COLORS.border },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  statusActiveText: { color: COLORS.success },
  statusInactiveText: { color: COLORS.textSecondary },
  editRow: { gap: 8 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  smallButton: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  smallButtonText: { color: COLORS.background, fontSize: 12, fontWeight: '700' },
  secondarySmallButton: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  secondarySmallText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  activateButton: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  deactivateButton: {
    backgroundColor: COLORS.error,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  disabled: { opacity: 0.45 },
});
