// motion-exempt: dev-only tool (slide modals), not a player surface.
import { uiPalette, colors, accent, typography, elevationStyle } from '@/lib/config/theme';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, Modal, Share, Pressable } from 'react-native';
import { OptimizedFlatList } from '../OptimizedFlatList';
import { remoteLogger, LogEntry } from '@/services/RemoteLoggingService';
import { X, Share2, Trash2, Search } from 'lucide-react-native';
import { logger } from '@/utils/logger';
import { fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface LogViewerProps {
  visible: boolean;
  onClose: () => void;
}

export default function LogViewer({ visible, onClose }: LogViewerProps) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLevel, setFilterLevel] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const unsubscribe = remoteLogger.subscribe((newLogs) => {
      setLogs(newLogs);
    });
    return unsubscribe;
  }, [visible]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchesSearch = 
        log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (log.context && JSON.stringify(log.context).toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesFilter = filterLevel ? log.level === filterLevel : true;

      return matchesSearch && matchesFilter;
    });
  }, [logs, searchQuery, filterLevel]);

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'DEBUG': return uiPalette.muted;
      case 'INFO': return colors.palette.info;
      case 'WARN': return accent.warning;
      case 'ERROR': return accent.danger;
      default: return uiPalette.lightMuted;
    }
  };

  const handleShare = async () => {
    try {
      const logText = filteredLogs.map(log => 
        `[${log.timestamp}] [${log.level}] ${log.message} ${log.context ? JSON.stringify(log.context) : ''}`
      ).join('\n');
      
      await Share.share({
        message: logText,
        title: 'App Logs',
      });
    } catch (error) {
      if (__DEV__) {
        logger.error('LogViewer error:', error);
      }
    }
  };

  const renderLogItem = useCallback(({ item }: { item: LogEntry }) => (
    <View style={styles.logItem}>
      <View style={styles.logHeader}>
        <Text style={[styles.logLevel, { color: getLevelColor(item.level) }]}>{item.level}</Text>
        <Text style={styles.logTime}>{new Date(item.timestamp).toLocaleTimeString()}</Text>
      </View>
      <Text style={styles.logMessage}>{item.message}</Text>
      {item.context && (
        <Text style={styles.logContext}>{JSON.stringify(item.context, null, 2)}</Text>
      )}
      {item.error && (
        <Text style={styles.logError}>{JSON.stringify(item.error, null, 2)}</Text>
      )}
    </View>
  ), []);

  const keyExtractor = useCallback((item: LogEntry) => item.id, []);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Log Viewer</Text>
          <View style={styles.headerButtons}>
            <Pressable onPress={handleShare} style={({ pressed }) => [styles.iconButton, pressed && { opacity: PRESSED_OPACITY }]}>
              <Share2 size={20} color={uiPalette.slate} />
            </Pressable>
            <Pressable onPress={() => remoteLogger.clearLogs()} style={({ pressed }) => [styles.iconButton, pressed && { opacity: PRESSED_OPACITY }]}>
              <Trash2 size={20} color="#EF4444" />
            </Pressable>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.iconButton, pressed && { opacity: PRESSED_OPACITY }]}>
              <X size={24} color={uiPalette.slate} />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Search size={16} color={uiPalette.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search logs..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <View style={styles.filterContainer}>
            {['DEBUG', 'INFO', 'WARN', 'ERROR'].map(level => (
              <Pressable
                key={level}
                style={({ pressed }) => [styles.filterChip,
                  filterLevel === level && styles.activeFilterChip,
                  { borderColor: getLevelColor(level) }, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => setFilterLevel(filterLevel === level ? null : level)}
              >
                <Text style={[
                  styles.filterText,
                  filterLevel === level && styles.activeFilterText,
                  { color: filterLevel === level ? uiPalette.white : getLevelColor(level) }
                ]}>{level}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <OptimizedFlatList
          data={filteredLogs}
          renderItem={renderLogItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          initialNumToRender={20}
          windowSize={5}
          maxToRenderPerBatch={10}
          removeClippedSubviews={true}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: uiPalette.lightSurface,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: uiPalette.white,
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.line,
  },
  title: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  iconButton: {
    padding: 4,
  },
  searchContainer: {
    padding: 16,
    backgroundColor: uiPalette.white,
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.line,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: uiPalette.paper,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: responsiveBorderRadius.md,
    borderWidth: 1,
    borderColor: uiPalette.line,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: fontScale(14),
    color: uiPalette.navy,
  },
  filterContainer: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    backgroundColor: uiPalette.white,
  },
  activeFilterChip: {
    backgroundColor: colors.palette.info, // Will be overridden by inline style
    borderColor: 'transparent',
  },
  filterText: {
    fontSize: fontScale(12),
    fontWeight: '600',
  },
  activeFilterText: {
    color: uiPalette.white,
  },
  listContent: {
    padding: 16,
  },
  logItem: {
    backgroundColor: uiPalette.white,
    padding: 12,
    borderRadius: responsiveBorderRadius.md,
    marginBottom: 8,
    ...elevationStyle('e1'),
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  logLevel: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
  },
  logTime: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
  },
  logMessage: {
    fontSize: fontScale(14),
    color: uiPalette.slate,
    marginBottom: 4,
  },
  logContext: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    fontFamily: 'monospace',
    backgroundColor: uiPalette.lightSurface,
    padding: 8,
    borderRadius: responsiveBorderRadius.sm,
    marginTop: 4,
  },
  logError: {
    fontSize: fontScale(12),
    color: accent.danger,
    fontFamily: 'monospace',
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: responsiveBorderRadius.sm,
    marginTop: 4,
  },
});


