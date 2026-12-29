<script module>
  const byCategory = {
    electronics: 'headphones',
    home: 'lamp',
    accessories: 'bag',
    education: 'books',
    games: 'game',
    clothing: 'shirt',
    sports: 'ball',
    creativity: 'pencils',
  };

  /** The drawing for a gift without a picture. Categories added in the settings get a balloon. */
  export const drawingFor = (categoryCode) => byCategory[categoryCode] || 'balloon';
</script>

<script>
  // Goes inside an <svg viewBox="0 0 100 100">; the thing stands on its lower edge
  export let name;
</script>

{#if name === 'headphones'}
  <path d="M20 70V54a30 30 0 0 1 60 0v16" fill="none" stroke="#D9573F" stroke-width="8" />
  <rect x="11" y="62" width="21" height="38" rx="9" fill="#F2C14E" />
  <rect x="68" y="62" width="21" height="38" rx="9" fill="#F2C14E" />
{:else if name === 'books'}
  <rect x="12" y="83" width="76" height="17" rx="3" fill="#1F7A55" />
  <rect x="20" y="66" width="64" height="17" rx="3" fill="#F2C14E" />
  <rect x="15" y="49" width="66" height="17" rx="3" fill="#6CA6C1" />
{:else if name === 'plant'}
  <path d="M50 70V34" stroke="#17593E" stroke-width="4" />
  <path d="M50 58C24 58 18 42 18 30c20 0 32 10 32 28z" fill="#1F7A55" />
  <path d="M50 50c0-20 12-30 32-30 0 16-8 30-32 30z" fill="#3C9A70" />
  <path d="M50 36C40 28 40 14 50 4c10 10 10 24 0 32z" fill="#1F7A55" />
  <path d="M27 66h46l-6 31a4 4 0 0 1-4 3H37a4 4 0 0 1-4-3z" fill="#D9573F" />
{:else if name === 'camera'}
  <path d="M34 48l5-10h22l5 10z" fill="#4E6472" />
  <rect x="9" y="46" width="82" height="54" rx="9" fill="#5F7888" />
  <rect x="9" y="60" width="82" height="13" fill="#F7E6C8" />
  <circle cx="50" cy="73" r="21" fill="#4E6472" />
  <circle cx="50" cy="73" r="14" fill="#6CA6C1" />
  <circle cx="45" cy="68" r="4" fill="#F7E6C8" />
  <rect x="73" y="51" width="11" height="6" rx="2" fill="#F2C14E" />
{:else if name === 'teapot'}
  <path d="M72 58h8a11 11 0 0 1 0 24h-9" fill="none" stroke="#2C8FA0" stroke-width="7" />
  <path d="M30 86C16 82 16 62 5 58l10-5c12 4 14 14 20 16z" fill="#2C8FA0" />
  <path
    d="M24 72c0-18 11-28 26-28s26 10 26 28c0 14-6 22-12 28H36c-6-6-12-14-12-28z"
    fill="#3BA7B8"
  />
  <path
    d="M35 47a26 26 0 0 1 30 0z"
    fill="#F7E6C8"
    stroke="#F7E6C8"
    stroke-width="4"
    stroke-linejoin="round"
  />
  <circle cx="50" cy="35" r="5" fill="#F2C14E" />
{:else if name === 'game'}
  <rect x="8" y="48" width="52" height="52" rx="10" fill="#D9573F" />
  <g fill="#F7E6C8">
    <circle cx="21" cy="61" r="4.5" />
    <circle cx="47" cy="61" r="4.5" />
    <circle cx="34" cy="74" r="4.5" />
    <circle cx="21" cy="87" r="4.5" />
    <circle cx="47" cy="87" r="4.5" />
  </g>
  <rect x="66" y="70" width="30" height="30" rx="7" fill="#F2C14E" />
  <g fill="#7A4A12">
    <circle cx="74" cy="78" r="3" />
    <circle cx="88" cy="92" r="3" />
  </g>
{:else if name === 'lamp'}
  <path d="M50 94V52" stroke="#5F7888" stroke-width="6" />
  <rect x="30" y="92" width="40" height="8" rx="4" fill="#5F7888" />
  <path d="M33 14h34l17 40H16z" fill="#F2C14E" />
  <path d="M16 54h68l-3-8H19z" fill="#D9573F" />
{:else if name === 'bag'}
  <path d="M34 46V32a16 16 0 0 1 32 0v14" fill="none" stroke="#7A4A12" stroke-width="6" />
  <path d="M20 42h60l7 52a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6z" fill="#D9573F" />
  <rect x="40" y="58" width="20" height="14" rx="4" fill="#F2C14E" />
{:else if name === 'shirt'}
  <path d="M36 18L10 32l9 22 11-5v51h40V49l11 5 9-22-26-14a14 14 0 0 1-28 0z" fill="#6CA6C1" />
  <path d="M30 66h40v10H30z" fill="#F7E6C8" />
{:else if name === 'ball'}
  <circle cx="50" cy="60" r="40" fill="#F2C14E" />
  <path
    d="M17 38c22 6 26 38 8 53M83 38c-22 6-26 38-8 53"
    fill="none"
    stroke="#F7E6C8"
    stroke-width="5"
  />
{:else if name === 'pencils'}
  <path d="M27 60V24l7-14 7 14v36z" fill="#F2C14E" />
  <path d="M43 60V14l7-14 7 14v46z" fill="#D9573F" />
  <path d="M59 60V28l7-14 7 14v32z" fill="#3C9A70" />
  <path d="M20 54h60l-5 42a4 4 0 0 1-4 4H29a4 4 0 0 1-4-4z" fill="#6CA6C1" />
  <path d="M22 68h56l-1.5 12h-53z" fill="#F7E6C8" />
{:else}
  <path d="M50 64c-5 12 6 18 0 36" fill="none" stroke="#8A8F98" stroke-width="3" />
  <path d="M50 4c17 0 27 12 27 27 0 17-15 30-27 30S23 48 23 31C23 16 33 4 50 4z" fill="#D9573F" />
  <path d="M43 68l7-9 7 9z" fill="#D9573F" />
  <path
    d="M36 28c1-7 5-11 11-13"
    fill="none"
    stroke="#F7E6C8"
    stroke-width="5"
    stroke-linecap="round"
  />
{/if}
