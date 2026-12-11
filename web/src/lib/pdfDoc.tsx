'use client';

/*
  PDF 파일을 브라우저 안에서 바로 만든다(인쇄 창 없이 내려받기).
  - 앱의 대화창 모양: 학생은 오른쪽 말풍선, AI는 왼쪽 아이콘 + 본문
  - 한글 글꼴(Pretendard, OFL)을 같은 서버(/fonts)에서 받아 PDF에 넣는다. 외부로 나가는 요청은 없다.
  - 글자를 선택·검색할 수 있는 텍스트 PDF다.
  이 파일은 내보내기 버튼을 누를 때만 불러온다(dynamic import).
*/
import { Document, Font, Page, Path, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer';
import type { Doc } from './core/types';

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: 'Pretendard',
    fonts: [
      { src: '/fonts/Pretendard-Regular.ttf', fontWeight: 400 },
      { src: '/fonts/Pretendard-Medium.ttf', fontWeight: 500 },
      { src: '/fonts/Pretendard-Bold.ttf', fontWeight: 700 },
    ],
  });
  // 영어 단어 중간에 하이픈(-)을 넣지 않는다
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

const C = { ink: '#151514', ink2: '#2E2D2A', muted: '#6A6862', faint: '#A3A099', line: '#E3E0D9', bubble: '#ECEAE4', mark: '#F6E3A1', soft: '#F4F3EF' };

const s = StyleSheet.create({
  page: { fontFamily: 'Pretendard', fontSize: 10.5, lineHeight: 1.7, color: C.ink2, paddingTop: 40, paddingBottom: 52, paddingHorizontal: 44 },
  head: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 10, marginBottom: 18 },
  pill: { borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, borderRadius: 99, paddingTop: 3, paddingBottom: 2, paddingHorizontal: 7, fontSize: 8, lineHeight: 1.2, color: C.muted },
  title: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: 700, color: C.ink },
  count: { fontSize: 8, color: C.muted },
  me: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 14 },
  bubble: {
    maxWidth: '82%', backgroundColor: C.bubble, color: C.ink, paddingVertical: 7, paddingHorizontal: 11,
    borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 12, borderBottomRightRadius: 4,
  },
  ai: { flexDirection: 'row', marginBottom: 14 },
  av: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', marginRight: 8, marginTop: 2 },
  aiBody: { flex: 1 },
  who: { fontSize: 7.5, fontWeight: 500, color: C.muted, marginBottom: 2 },
  ex: { fontSize: 8.5, color: C.faint },
  chg: { backgroundColor: C.mark, color: C.ink },
  foot: { position: 'absolute', bottom: 24, left: 44, right: 44, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: C.faint },
});

/** "{순화: 너무}" 같은 변경 표시는 노란 칩으로 */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\{(?:가림|순화|삭제|제외)[^}]*\})/g);
  return <>{parts.map((p, i) => (/^\{(가림|순화|삭제|제외)/.test(p) ? <Text key={i} style={s.chg}>{p}</Text> : p))}</>;
}

function ChatPdf({ doc }: { doc: Doc }) {
  const metaLine = [doc.meta.service, doc.meta.model, doc.meta.date].filter(Boolean).join(' · ');
  return (
    <Document title={doc.title} author="AI 활용 기록장" creator="AI 활용 기록장">
      <Page size="A4" style={s.page}>
        <View style={s.head} fixed={false}>
          <Text style={s.pill}>{doc.meta.service || '대화'}</Text>
          <Text style={s.title}>{doc.title}</Text>
          <Text style={s.count}>메시지 {doc.blocks.length}개</Text>
        </View>
        {doc.blocks.map((b, i) => {
          const excluded = b.text === '{제외된 메시지}';
          if (b.role === 'user') {
            return (
              <View key={i} style={s.me} wrap>
                {excluded ? <Text style={s.ex}>제외된 메시지</Text> : <Text style={s.bubble}><Rich text={b.text} /></Text>}
              </View>
            );
          }
          return (
            <View key={i} style={s.ai} wrap>
              <View style={s.av}>
                <Svg width={9} height={9} viewBox="0 0 24 24"><Path d="M12 3l1.8 4.9L19 9.7l-4.2 3.2L16.2 18 12 15.1 7.8 18l1.4-5.1L5 9.7l5.2-1.8z" fill={C.mark} /></Svg>
              </View>
              <View style={s.aiBody}>
                <Text style={s.who}>{doc.meta.service || 'AI'}</Text>
                {excluded ? <Text style={s.ex}>제외된 메시지</Text> : <Text><Rich text={b.text} /></Text>}
              </View>
            </View>
          );
        })}
        <View style={s.foot} fixed>
          <Text>{metaLine}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function makePdfBlob(doc: Doc): Promise<Blob> {
  registerFonts();
  return pdf(<ChatPdf doc={doc} />).toBlob();
}
