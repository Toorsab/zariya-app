import React, { useState } from 'react';
import { View, TouchableOpacity, ImageBackground, Modal, ScrollView, StyleSheet } from 'react-native';
import { Text, Icon, LoadingState, ErrorState, EmptyState, Skeleton, Image } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";

// Phase 1 redesign — the old version of this file was a single full-width
// tap-target (checkbox + text) per sub-service. This version splits each
// card into 3 independent zones per the Phase 1 spec:
//   1. Image (tap -> info modal with description + inclusions/exclusions)
//   2. Add button -> inline qty stepper (-, qty, +)
//   3. Name/price text (display only, not tappable)
//
// Selection state is now qty-based (cartItems: {subService, qty}[]) instead
// of a plain selected-or-not array, so the same sub-service can be added
// more than once (e.g. "AC Repair x2").

export default function SubServiceList({
  subServices,
  loading,
  error,
  cartItems,
  accentColor,
  tintColor,
  onQtyChange,
  onRetry
}) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [infoService, setInfoService] = useState(null);

  if (loading) {
    // Always neutral gray, regardless of which service is selected — a
    // per-service tinted skeleton (accentColor) made the loading state
    // look like a different, less-polished screen depending on which
    // service the customer picked. Keep loading states visually
    // consistent across the whole app.
    return <Skeleton variant="listItem" count={3} />;
  }
  if (error) {
    return <ErrorState fullScreen={false} message="Could not load these services" onRetry={onRetry} />;
  }
  if (subServices.length === 0) {
    return <EmptyState fullScreen={false} icon="clipboard" title="No services found" desc="Please contact admin" />;
  }

  const qtyFor = id => cartItems.find(item => item.subService.id === id)?.qty || 0;

  return <>
      {subServices.map(s => {
      const qty = qtyFor(s.id);
      const isActive = qty > 0;
      return <View key={s.id} style={[styles.card, isActive && { borderColor: accentColor, backgroundColor: tintColor }]}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setInfoService(s)} style={styles.imageZone}>
              {s.image_url ? <ImageBackground source={{ uri: s.image_url }} resizeMode="cover" style={styles.image} imageStyle={{ borderRadius: radii.md }}>
                  <View style={styles.infoBadge}>
                    <Icon name="info" size="xs" color="inverse" />
                  </View>
                </ImageBackground> : <View style={[styles.image, styles.imageFallback, { backgroundColor: tintColor }]}>
                  <Icon name="tool" size="lg" color={accentColor} />
                </View>}
            </TouchableOpacity>

            <View style={styles.body}>
              <View style={styles.nameRow}>
                <Text variant="bodyStrong" style={isActive && { color: accentColor }}>{s.name}</Text>
                {s.is_general_visit && <View style={styles.defaultTag}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: colors.text.secondary }}>DEFAULT</Text>
                  </View>}
              </View>
              <Text variant="bodyStrong" style={{ color: accentColor }}>Rs. {s.price}</Text>
            </View>

            {qty === 0 ? <TouchableOpacity style={[styles.addBtn, { borderColor: accentColor }]} onPress={() => onQtyChange(s, 1)}>
                <Text style={{ color: accentColor, fontWeight: '800', fontSize: 13 }}>Add</Text>
              </TouchableOpacity> : <View style={[styles.stepper, { borderColor: accentColor }]}>
                <TouchableOpacity style={styles.stepperBtn} onPress={() => onQtyChange(s, qty - 1)}>
                  <Icon name="minus" size="xs" color="primary" />
                </TouchableOpacity>
                <Text style={styles.stepperQty}>{qty}</Text>
                <TouchableOpacity style={styles.stepperBtn} onPress={() => onQtyChange(s, qty + 1)}>
                  <Icon name="plus" size="xs" color="primary" />
                </TouchableOpacity>
              </View>}
          </View>;
    })}

      <Modal visible={!!infoService} transparent animationType="slide" onRequestClose={() => setInfoService(null)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* FEATURE (Issue #v): the detail modal used to be text-only —
                  a customer tapping the icon to learn more never actually
                  saw the picture, only inclusions/exclusions/description.
                  Showing the real photo here (large) is what "full info"
                  actually means for a service they can't inspect in person
                  before booking. Falls back to the same tool-icon tile used
                  in the list when no image is set, so the layout never
                  collapses to nothing. */}
              {infoService?.image_url ? <Image source={{ uri: infoService.image_url }} style={styles.modalImage} resizeMode="cover" /> : <View style={[styles.modalImage, styles.modalImageFallback, { backgroundColor: tintColor }]}>
                  <Icon name="tool" size="xl" color={accentColor} />
                </View>}

              <Text style={styles.modalTitle}>{infoService?.name}</Text>
              {infoService?.description ? <Text style={styles.modalDesc}>{infoService.description}</Text> : null}

              {infoService?.inclusions?.length > 0 && <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Included</Text>
                  {infoService.inclusions.map((item, i) => <View key={i} style={styles.listRow}>
                      <Icon name="check" size="xs" color="success" />
                      <Text style={styles.listText}>{item}</Text>
                    </View>)}
                </View>}

              {infoService?.exclusions?.length > 0 && <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Not Included</Text>
                  {infoService.exclusions.map((item, i) => <View key={i} style={styles.listRow}>
                      <Icon name="x" size="xs" color="danger" />
                      <Text style={styles.listText}>{item}</Text>
                    </View>)}
                </View>}
            </ScrollView>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setInfoService(null)}>
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>;
}

const CARD_HEIGHT = 64;

const createStyles = colors => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    marginBottom: spacing.sm
  },
  imageZone: {
    width: CARD_HEIGHT,
    height: CARD_HEIGHT
  },
  image: {
    width: CARD_HEIGHT,
    height: CARD_HEIGHT,
    borderRadius: radii.md,
    overflow: 'hidden'
  },
  imageFallback: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  infoBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  body: {
    flex: 1,
    gap: 2
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  defaultTag: {
    backgroundColor: colors.surface.cardAlt,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2
  },
  addBtn: {
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm - 2
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: 2
  },
  stepperBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepperQty: {
    minWidth: 20,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 13,
    color: colors.text.primary
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  modalCard: {
    backgroundColor: colors.surface.card,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.xl,
    maxHeight: '75%'
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs
  },
  modalImage: {
    width: '100%',
    height: 180,
    borderRadius: radii.lg,
    marginBottom: spacing.lg
  },
  modalImageFallback: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalDesc: {
    fontSize: 13,
    color: colors.text.secondary,
    marginBottom: spacing.lg
  },
  section: {
    marginBottom: spacing.lg
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.05,
    marginBottom: spacing.sm
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs + 2
  },
  listText: {
    fontSize: 13,
    color: colors.text.primary,
    flex: 1
  },
  closeBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.pill,
    padding: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.sm
  },
  closeBtnText: {
    color: colors.text.inverse,
    fontWeight: '800',
    fontSize: 14
  }
});
