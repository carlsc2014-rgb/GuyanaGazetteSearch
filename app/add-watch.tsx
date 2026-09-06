import { router } from 'expo-router';
import { useState } from 'react';
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

import { supabase } from '../lib/supabase';

export default function AddWatchScreen() {
  const [watchType, setWatchType] = useState<'property' | 'mining'>('property');

  const [watchName, setWatchName] = useState('');
  const [personOrCompany, setPersonOrCompany] = useState('');
  const [propertyDescription, setPropertyDescription] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [villageOrArea, setVillageOrArea] = useState('');
  const [transportNumber, setTransportNumber] = useState('');
  const [claimNumber, setClaimNumber] = useState('');
  const [miningDistrict, setMiningDistrict] = useState('');
  const [commodity, setCommodity] = useState('');

  const [saving, setSaving] = useState(false);

  async function saveWatch() {
    if (!watchName.trim()) {
      Alert.alert('Watch name required', 'Please enter a name for this watch.');
      return;
    }

    setSaving(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setSaving(false);
      Alert.alert(
        'Sign in required',
        'You must be signed in before you can create a watch.'
      );
      return;
    }

    const { error } = await supabase.from('watch_items').insert({
      user_id: user.id,
      watch_type: watchType,
      watch_name: watchName.trim(),
      person_or_company: personOrCompany.trim() || null,
      property_description: propertyDescription.trim() || null,
      lot_number: lotNumber.trim() || null,
      village_or_area: villageOrArea.trim() || null,
      transport_number: transportNumber.trim() || null,
      claim_number: claimNumber.trim() || null,
      mining_district: miningDistrict.trim() || null,
      commodity: commodity.trim() || null,
      is_active: true,
    });

    setSaving(false);

    if (error) {
      Alert.alert('Could not save watch', error.message);
      return;
    }

    Alert.alert('Watch created', 'Your watch has been saved.');

    router.back();
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Add a Watch</Text>

      <Text style={styles.subtitle}>
        Monitor a person, property, company, mining claim, permit, or location.
      </Text>

      <View style={styles.typeRow}>
        <TouchableOpacity
          style={[
            styles.typeButton,
            watchType === 'property' && styles.typeButtonActive,
          ]}
          onPress={() => setWatchType('property')}
        >
          <Text
            style={[
              styles.typeButtonText,
              watchType === 'property' && styles.typeButtonTextActive,
            ]}
          >
            Property Watch
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.typeButton,
            watchType === 'mining' && styles.typeButtonActive,
          ]}
          onPress={() => setWatchType('mining')}
        >
          <Text
            style={[
              styles.typeButtonText,
              watchType === 'mining' && styles.typeButtonTextActive,
            ]}
          >
            Mining Watch
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Watch Name *</Text>
      <TextInput
        style={styles.input}
        value={watchName}
        onChangeText={setWatchName}
        placeholder="Example: My Georgetown Property"
      />

      <Text style={styles.label}>Person or Company</Text>
      <TextInput
        style={styles.input}
        value={personOrCompany}
        onChangeText={setPersonOrCompany}
        placeholder="Example: John Persaud"
      />

      {watchType === 'property' ? (
        <>
          <Text style={styles.label}>Property Description</Text>
          <TextInput
            style={styles.input}
            value={propertyDescription}
            onChangeText={setPropertyDescription}
            placeholder="Example: House and land"
          />

          <Text style={styles.label}>Lot Number</Text>
          <TextInput
            style={styles.input}
            value={lotNumber}
            onChangeText={setLotNumber}
            placeholder="Example: 42"
          />

          <Text style={styles.label}>Village or Area</Text>
          <TextInput
            style={styles.input}
            value={villageOrArea}
            onChangeText={setVillageOrArea}
            placeholder="Example: Georgetown"
          />

          <Text style={styles.label}>Transport Number</Text>
          <TextInput
            style={styles.input}
            value={transportNumber}
            onChangeText={setTransportNumber}
            placeholder="Example: 1234"
          />
        </>
      ) : (
        <>
          <Text style={styles.label}>Claim or Permit Number</Text>
          <TextInput
            style={styles.input}
            value={claimNumber}
            onChangeText={setClaimNumber}
            placeholder="Example: 153/2009"
          />

          <Text style={styles.label}>Mining District</Text>
          <TextInput
            style={styles.input}
            value={miningDistrict}
            onChangeText={setMiningDistrict}
            placeholder="Example: Mazaruni"
          />

          <Text style={styles.label}>Commodity</Text>
          <TextInput
            style={styles.input}
            value={commodity}
            onChangeText={setCommodity}
            placeholder="Example: Gold"
          />
        </>
      )}

      <TouchableOpacity
        style={[styles.saveButton, saving && styles.saveButtonDisabled]}
        onPress={saveWatch}
        disabled={saving}
      >
        <Text style={styles.saveButtonText}>
          {saving ? 'Saving...' : 'Save Watch'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 50,
    backgroundColor: '#F4F7F5',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: '#5C6B63',
    marginBottom: 24,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A8B8AE',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  typeButtonActive: {
    backgroundColor: '#0F6B3D',
    borderColor: '#0F6B3D',
  },
  typeButtonText: {
    fontWeight: '600',
    color: '#33453A',
  },
  typeButtonTextActive: {
    color: '#FFFFFF',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CAD5CE',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  saveButton: {
    marginTop: 28,
    backgroundColor: '#0F6B3D',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});