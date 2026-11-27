import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  fetchAuditEvents,
  type AuditEvent,
} from '../api/client';

interface Props {
  token: string;
  isOnline: boolean;
}

const PAGE_SIZE = 10;

const formatEventDate = (value: string): string => {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return 'Fecha no disponible';
  }

  return date.toLocaleString('es-MX');
};

export default function SoporteTiScreen({
  token,
  isOnline,
}: Props) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const mounted = useRef(false);

  const loadPage = useCallback(async (
    requestedPage: number,
  ): Promise<void> => {
    const currentRequest = ++requestId.current;

    setItems([]);
    setTotal(0);

    if (!isOnline) {
      setLoading(false);
      setError('La auditoría requiere conexión con el servidor.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetchAuditEvents(
        token,
        requestedPage,
        PAGE_SIZE,
      );

      if (!mounted.current || currentRequest !== requestId.current) {
        return;
      }

      setItems(response.items);
      setTotal(response.total);
      setPage(response.page);
    } catch (failure) {
      if (!mounted.current || currentRequest !== requestId.current) {
        return;
      }

      setItems([]);
      setTotal(0);
      setError(
        failure instanceof Error
          ? failure.message
          : 'No fue posible consultar la auditoría.',
      );
    } finally {
      if (mounted.current && currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }, [isOnline, token]);

  useEffect(() => {
    mounted.current = true;
    setPage(1);
    setItems([]);
    setTotal(0);
    void loadPage(1);

    return () => {
      mounted.current = false;
      requestId.current += 1;
    };
  }, [loadPage]);

  const lastPage = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE),
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>Soporte TI</Text>

      <Text style={styles.description}>
        Consulta de eventos de auditoría del sistema.
        Esta sección es de solo lectura.
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusText}>
          {isOnline
            ? 'Conexión disponible'
            : 'Sin conexión con el servidor'}
        </Text>

        <Text style={styles.secondary}>
          Total de eventos: {total}
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.button,
          (loading || !isOnline) && styles.disabled,
        ]}
        disabled={loading || !isOnline}
        onPress={() => void loadPage(page)}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          Actualizar auditoría
        </Text>
      </TouchableOpacity>

      {loading && (
        <ActivityIndicator
          size="large"
          color="#7A0010"
          style={styles.loader}
        />
      )}

      {!!error && (
        <Text style={styles.error}>{error}</Text>
      )}

      {!loading && !error && items.length === 0 && (
        <Text style={styles.secondary}>
          No hay eventos para mostrar.
        </Text>
      )}

      {items.map((item) => (
        <View key={item.id} style={styles.eventCard}>
          <Text style={styles.eventTitle}>
            {item.event}
          </Text>

          <Text style={styles.eventText}>
            Empleado: {item.actorEmployeeNumber ?? 'No identificado'}
          </Text>

          <Text style={styles.eventText}>
            Entidad: {item.entity}
          </Text>

          <Text style={styles.date}>
            {formatEventDate(item.createdAt)}
          </Text>
        </View>
      ))}

      <View style={styles.pagination}>
        <TouchableOpacity
          style={[
            styles.pageButton,
            (page <= 1 || loading || !isOnline) &&
              styles.disabled,
          ]}
          disabled={page <= 1 || loading || !isOnline}
          onPress={() => void loadPage(page - 1)}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Anterior</Text>
        </TouchableOpacity>

        <Text style={styles.pageLabel}>
          {page} / {lastPage}
        </Text>

        <TouchableOpacity
          style={[
            styles.pageButton,
            (page >= lastPage || loading || !isOnline) &&
              styles.disabled,
          ]}
          disabled={page >= lastPage || loading || !isOnline}
          onPress={() => void loadPage(page + 1)}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Siguiente</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#7A0010',
    marginBottom: 10,
  },
  description: {
    color: '#444444',
    fontSize: 14,
    marginBottom: 16,
  },
  statusCard: {
    backgroundColor: '#F3F3F3',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  statusText: {
    fontWeight: '600',
    color: '#303030',
    marginBottom: 4,
  },
  secondary: {
    color: '#666666',
    fontSize: 13,
  },
  button: {
    backgroundColor: '#7A0010',
    padding: 13,
    alignItems: 'center',
    borderRadius: 10,
    marginBottom: 12,
  },
  pageButton: {
    backgroundColor: '#7A0010',
    padding: 11,
    borderRadius: 9,
    minWidth: 94,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  disabled: {
    opacity: 0.45,
  },
  loader: {
    marginVertical: 16,
  },
  error: {
    color: '#A00020',
    marginVertical: 12,
  },
  eventCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  eventTitle: {
    fontWeight: '700',
    color: '#7A0010',
    marginBottom: 8,
  },
  eventText: {
    color: '#444444',
    marginBottom: 4,
  },
  date: {
    color: '#777777',
    fontSize: 12,
    marginTop: 6,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  pageLabel: {
    fontWeight: '600',
    color: '#444444',
  },
});