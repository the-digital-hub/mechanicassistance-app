import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

/** The search field with, beside it, the button of the filters (red count when some are on). */
export function SearchRow({ value, onChange, placeholder, active, onOpen, label, testID }: { value: string; onChange: (v: string) => void; placeholder: string; active: number; onOpen: () => void; label: string; testID: string }) {
  return (
    <View className="flex-row items-center mb-4" style={{ gap: 10 }}>
      <View className="flex-1 flex-row items-center bg-white rounded-2xl px-4 border border-gray-200" style={{ height: 52 }}>
        <Search size={20} color="#9CA3AF" />
        <TextInput
          placeholder={placeholder}
          value={value}
          onChangeText={onChange}
          className="flex-1 ml-3 font-outfit-regular"
          style={{ fontSize: 16, letterSpacing: 0, textAlign: 'left' }}
          placeholderTextColor="#9CA3AF"
        />
      </View>
      <TouchableOpacity
        onPress={onOpen}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="items-center justify-center"
        style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: active > 0 ? '#1E56E3' : '#EAF1FF' }}
        testID={testID}
      >
        <SlidersHorizontal size={22} color={active > 0 ? '#FFFFFF' : '#1E56E3'} />
        {active > 0 ? (
          <View className="items-center justify-center" style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#CF6B6B', borderWidth: 2, borderColor: '#F6F8FC' }}>
            <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 15, color: '#FFFFFF' }}>{active}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

/** What the list is filtered by, as a chip that takes it off. */
export function FilterChip({ label, onClear, testID }: { label: string; onClear: () => void; testID: string }) {
  return (
    <View className="flex-row flex-wrap items-center mb-4" style={{ gap: 8 }}>
      <TouchableOpacity onPress={onClear} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center" style={{ gap: 6, minHeight: 32, paddingLeft: 12, paddingRight: 8, borderRadius: 100, backgroundColor: '#EAF1FF' }} testID={testID}>
        <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#1E56E3' }}>{label}</Text>
        <X size={14} color="#1E56E3" />
      </TouchableOpacity>
    </View>
  );
}
