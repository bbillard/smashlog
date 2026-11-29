import { Ionicons } from "@expo/vector-icons";
import { ReactNode, useRef, useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";

import { useAppTheme } from "@/src/hooks/useAppTheme";
import { shouldShowScrollHint } from "@/src/utils/scrollHint";

interface ScrollHintViewProps extends ScrollViewProps {
  /** Couleur du fond sous la zone défilante (le dégradé du bas s'y fond). */
  fadeColor: string;
  /** Style du conteneur (ex. { flex: 1 } plein écran, { flexShrink: 1 } dans un panneau du bas). */
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const FADE_HEIGHT = 44;
/** Opacité de chaque bande du fondu, de haut en bas. */
const FADE_STEPS = [0.1, 0.25, 0.45, 0.65, 0.8, 0.92];

/**
 * ScrollView qui signale qu'il reste du contenu en dessous : dégradé en bas
 * de la zone + pastille « chevron » touchable (fait défiler d'environ un
 * écran). Disparaît quand tout tient à l'écran ou une fois en bas.
 * Retour de test du 29/11 : sur les écrans de la Saisie express trop longs,
 * rien n'indiquait qu'on pouvait faire défiler. Utilisé par le formulaire
 * d'exercice, la modale Saisie express et ses panneaux du bas.
 */
export function ScrollHintView({ fadeColor, containerStyle, children, onScroll, onLayout, onContentSizeChange, ...scrollProps }: ScrollHintViewProps) {
  const { theme } = useAppTheme();
  const scrollRef = useRef<ScrollView>(null);
  const [visibleHeight, setVisibleHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const visible = shouldShowScrollHint(contentHeight, visibleHeight, offsetY);

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setOffsetY(event.nativeEvent.contentOffset.y);
    onScroll?.(event);
  }

  return (
    <View style={[styles.container, containerStyle]}>
      <ScrollView
        ref={scrollRef}
        {...scrollProps}
        scrollEventThrottle={scrollProps.scrollEventThrottle ?? 32}
        onScroll={handleScroll}
        onLayout={(event) => {
          setVisibleHeight(event.nativeEvent.layout.height);
          onLayout?.(event);
        }}
        onContentSizeChange={(width, height) => {
          setContentHeight(height);
          onContentSizeChange?.(width, height);
        }}
      >
        {children}
      </ScrollView>
      {visible ? (
        <View style={styles.hint} pointerEvents="box-none">
          {/* Fondu vers le fond : bandes de plus en plus opaques (sans dépendance de dégradé). */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {FADE_STEPS.map((opacity, i) => (
              <View key={i} style={[styles.fadeBand, { backgroundColor: fadeColor, opacity }]} />
            ))}
          </View>
          <Pressable
            onPress={() => scrollRef.current?.scrollTo({ y: offsetY + visibleHeight * 0.8, animated: true })}
            accessibilityRole="button"
            accessibilityLabel="Faire défiler vers le bas"
            hitSlop={10}
            style={[styles.pill, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
          >
            <Ionicons name="chevron-down" size={18} color={theme.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
  },
  hint: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: FADE_HEIGHT,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 6,
  },
  fadeBand: {
    flex: 1,
  },
  pill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
