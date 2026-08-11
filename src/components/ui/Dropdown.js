import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Modal, FlatList, ActivityIndicator } from 'react-native';
import Text from './Text';
import Icon from './Icon';
import { colors, spacing, radii } from '../../theme/tokens';

// Dropdown — a simple tap-to-open select control. Shows the current value
// (or a placeholder) with a chevron, and opens a modal list of options to
// pick from. Used anywhere the app needs a single choice picked from a
// list of strings, e.g. city selection.
//
// Usage:
//   <Dropdown
//     value={city}
//     options={enabledCities}
//     placeholder="Shehar chunein"
//     onChange={setCity}
//   />
export default function Dropdown({
  value,
  options = [],
  placeholder = 'Select',
  onChange,
  disabled = false,
  loading = false,
}) {
  const [open, setOpen] = useState(false);

  const handleSelect = (option) => {
    setOpen(false);
    onChange?.(option);
  };

  return (
    <View>
      <TouchableOpacity
        style={[styles.trigger, disabled && styles.triggerDisabled]}
        onPress={() => !disabled && !loading && setOpen(true)}
        activeOpacity={0.75}
        disabled={disabled || loading}
      >
        <Text
          variant="body"
          style={value ? styles.valueText : styles.placeholderText}
          numberOfLines={1}
        >
          {loading ? 'Loading...' : (value || placeholder)}
        </Text>
        {loading ? (
          <ActivityIndicator size="small" color={colors.text.muted} />
        ) : (
          <Icon name="chevron-down" size="sm" color="muted" />
        )}
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={() => setOpen(false)}
        >
          <View style={styles.sheet} onStartShouldSetResponder={() => true}>
            <Text variant="h3" style={styles.sheetTitle}>{placeholder}</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              style={styles.list}
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <TouchableOpacity
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.7}
                  >
                    <Text variant="body" style={selected ? styles.optionTextSelected : styles.optionText}>
                      {item}
                    </Text>
                    {selected && <Icon name="check" size="sm" color={colors.brand.default} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  triggerDisabled: { opacity: 0.6 },
  valueText: { color: colors.text.primary, flex: 1 },
  placeholderText: { color: colors.text.muted, flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface.card,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: '70%',
  },
  sheetTitle: { marginBottom: spacing.md },
  list: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  optionSelected: {},
  optionText: { color: colors.text.primary },
  optionTextSelected: { color: colors.brand.default, fontWeight: '600' },
});
