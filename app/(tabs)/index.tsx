import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../../lib/supabase';

type GazetteNotice = {
  id: number;
  title: string | null;
  notice_type: string;
  category: string | null;
  notice_text: string;
  person_or_company: string | null;
  property_description: string | null;
  lot_number: string | null;
  village_or_area: string | null;
  transport_number: string | null;
  claim_number: string | null;
  mining_district: string | null;
  publication_date: string;
  objection_deadline: string | null;
  licence_number: string | null;
  file_reference: string | null;
  permit_type: string | null;
  notice_action: string | null;
};

export default function HomeScreen() {
  const [notices, setNotices] = useState<GazetteNotice[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [expandedNoticeId, setExpandedNoticeId] = useState<number | null>(null);

  useEffect(() => {
    loadNotices();
  }, []);

  async function loadNotices() {
    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('gazette_notices')
      .select(`
        id,
        title,
        notice_type,
        category,
        notice_text,
        person_or_company,
        property_description,
        lot_number,
        village_or_area,
        transport_number,
        claim_number,
        mining_district,
        publication_date,
        objection_deadline,
        licence_number,
        file_reference,
        permit_type,
        notice_action
      `)
      .order('publication_date', { ascending: false });

    if (error) {
      console.log('Gazette error:', error);
      setErrorMessage(error.message);
      setNotices([]);
    } else {
      setNotices(data ?? []);
    }

    setLoading(false);
  }

  const searchText = search.trim().toLowerCase();

  const filteredNotices = notices.filter((notice) => {
    if (!searchText) return true;

    const searchableText = [
      notice.title,
      notice.notice_type,
      notice.category,
      notice.notice_text,
      notice.person_or_company,
      notice.property_description,
      notice.lot_number,
      notice.village_or_area,
      notice.transport_number,
      notice.claim_number,
      notice.mining_district,
      notice.licence_number,
      notice.file_reference,
      notice.permit_type,
      notice.notice_action,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchableText.includes(searchText);
  });

  function formatDate(date: string | null) {
    if (!date) return '';

    const parsedDate = new Date(`${date}T00:00:00`);

    return parsedDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  function getPreview(text: string) {
    const cleanText = text.replace(/\s+/g, ' ').trim();

    if (cleanText.length <= 260) {
      return cleanText;
    }

    return `${cleanText.slice(0, 260)}...`;
  }

  function toggleNotice(id: number) {
    setExpandedNoticeId((current) => (current === id ? null : id));
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Guyana Gazette Search</Text>

        <Text style={styles.subtitle}>
          Search important property and mining notices before it is too late.
        </Text>

        <TextInput
          style={styles.searchInput}
          placeholder="Search name, property, claim or location"
          placeholderTextColor="#7A867F"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <View style={styles.watchRow}>
          <TouchableOpacity
  style={styles.watchCard}
  onPress={() => router.push('/add-watch')}
>
            <Text style={styles.watchIcon}>🏠</Text>
            <Text style={styles.watchTitle}>Property Watch</Text>
            <Text style={styles.watchDescription}>
              Monitor property notices
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.watchCard} activeOpacity={0.8}>
            <Text style={styles.watchIcon}>⛏️</Text>
            <Text style={styles.watchTitle}>Mining Claim Watch</Text>
            <Text style={styles.watchDescription}>
              Monitor mining interests
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Gazette Notices</Text>

          {!loading && !errorMessage ? (
            <Text style={styles.resultCount}>
              {filteredNotices.length}{' '}
              {filteredNotices.length === 1 ? 'result' : 'results'}
            </Text>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator size="large" />
        ) : errorMessage ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Connection Error</Text>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : filteredNotices.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching notices</Text>
            <Text style={styles.emptyText}>
              Try searching another name, property, claim number, file
              reference or location.
            </Text>
          </View>
        ) : (
          filteredNotices.map((notice) => {
            const isExpanded = expandedNoticeId === notice.id;
            const isMining =
              notice.notice_type.toLowerCase().includes('mining');

            return (
              <View key={notice.id} style={styles.noticeCard}>
                <View style={styles.cardTopRow}>
                  <View
                    style={[
                      styles.typeBadge,
                      isMining && styles.miningBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        isMining && styles.miningBadgeText,
                      ]}
                    >
                      {isMining ? '⛏ MINING' : notice.notice_type.toUpperCase()}
                    </Text>
                  </View>

                  <Text style={styles.publicationDate}>
                    {formatDate(notice.publication_date)}
                  </Text>
                </View>

                <Text style={styles.noticeTitle}>
                  {notice.person_or_company ||
                    notice.title ||
                    'Gazette Notice'}
                </Text>

                {notice.notice_action ? (
                  <InfoRow
                    label="Action"
                    value={notice.notice_action}
                  />
                ) : null}

                {notice.permit_type ? (
                  <InfoRow
                    label="Permit Type"
                    value={notice.permit_type}
                  />
                ) : null}

                {notice.licence_number ? (
                  <InfoRow
                    label="Licence"
                    value={notice.licence_number}
                  />
                ) : null}

                {notice.file_reference ? (
                  <InfoRow
                    label="File"
                    value={notice.file_reference}
                  />
                ) : null}

                {notice.claim_number ? (
                  <InfoRow
                    label="Claim"
                    value={notice.claim_number}
                  />
                ) : null}

                {notice.mining_district ? (
                  <InfoRow
                    label="District"
                    value={notice.mining_district}
                  />
                ) : null}

                {notice.property_description ? (
                  <InfoRow
                    label="Property"
                    value={notice.property_description}
                  />
                ) : null}

                {notice.lot_number ? (
                  <InfoRow
                    label="Lot"
                    value={notice.lot_number}
                  />
                ) : null}

                {notice.village_or_area ? (
                  <InfoRow
                    label="Area"
                    value={notice.village_or_area}
                  />
                ) : null}

                {notice.transport_number ? (
                  <InfoRow
                    label="Transport"
                    value={notice.transport_number}
                  />
                ) : null}

                {notice.objection_deadline ? (
                  <View style={styles.deadlineBox}>
                    <Text style={styles.deadlineLabel}>
                      Possible objection deadline
                    </Text>
                    <Text style={styles.deadlineDate}>
                      {formatDate(notice.objection_deadline)}
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.noticePreview}>
                  {isExpanded
                    ? notice.notice_text
                    : getPreview(notice.notice_text)}
                </Text>

                {notice.notice_text.length > 260 ? (
                  <TouchableOpacity
                    style={styles.viewButton}
                    onPress={() => toggleNotice(notice.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.viewButtonText}>
                      {isExpanded ? 'Hide Full Notice' : 'View Full Notice'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })
        )}

        <Text style={styles.disclaimer}>
          Gazette Search provides informational alerts and search tools.
          Always verify information against the official Gazette or relevant
          government authority.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}:</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7F4',
  },

  container: {
    padding: 20,
    paddingBottom: 50,
  },

  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#123D2A',
    marginTop: 20,
  },

  subtitle: {
    fontSize: 16,
    lineHeight: 23,
    color: '#5A675F',
    marginTop: 8,
    marginBottom: 22,
  },

  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5DDD8',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 16,
    color: '#17231D',
    marginBottom: 18,
  },

  watchRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },

  watchCard: {
    flex: 1,
    backgroundColor: '#E2EFE7',
    borderRadius: 16,
    padding: 16,
    minHeight: 125,
    justifyContent: 'center',
  },

  watchIcon: {
    fontSize: 28,
    marginBottom: 8,
  },

  watchTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#123D2A',
  },

  watchDescription: {
    fontSize: 12,
    color: '#5B6D63',
    marginTop: 4,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#1E2D25',
  },

  resultCount: {
    fontSize: 13,
    color: '#6A756F',
  },

  noticeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E7E4',
  },

  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },

  typeBadge: {
    backgroundColor: '#DCEFE3',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  miningBadge: {
    backgroundColor: '#FFF1CC',
  },

  typeText: {
    color: '#12623A',
    fontSize: 11,
    fontWeight: '800',
  },

  miningBadgeText: {
    color: '#775A00',
  },

  publicationDate: {
    fontSize: 12,
    color: '#6C7771',
    flexShrink: 1,
    textAlign: 'right',
  },

  noticeTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#1A2921',
    marginBottom: 12,
  },

  infoRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },

  infoLabel: {
    width: 92,
    fontSize: 14,
    fontWeight: '700',
    color: '#526159',
  },

  infoValue: {
    flex: 1,
    fontSize: 14,
    color: '#26372E',
  },

  deadlineBox: {
    backgroundColor: '#FFF2F0',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    marginBottom: 10,
  },

  deadlineLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B42318',
  },

  deadlineDate: {
    fontSize: 16,
    fontWeight: '800',
    color: '#B42318',
    marginTop: 3,
  },

  noticePreview: {
    fontSize: 14,
    lineHeight: 21,
    color: '#536159',
    marginTop: 12,
  },

  viewButton: {
    backgroundColor: '#123D2A',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 14,
    alignItems: 'center',
  },

  viewButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },

  errorCard: {
    backgroundColor: '#FFF1F0',
    borderRadius: 14,
    padding: 16,
  },

  errorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#B42318',
    marginBottom: 5,
  },

  errorText: {
    color: '#7A271A',
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#26372E',
    textAlign: 'center',
  },

  emptyText: {
    color: '#68746D',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 5,
  },

  disclaimer: {
    fontSize: 11,
    lineHeight: 17,
    color: '#7A857F',
    textAlign: 'center',
    marginTop: 12,
  },
});