import { memo } from 'react';

/**
 * Full-viewport static Spider-Man Manhattan web & suit-lighting backdrop.
 * Pure static SVG + CSS gradients — zero animations, zero blur filters, zero JS overhead.
 */
export const StageBackdrop = memo(function StageBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle diagonal comic halftone/beam accents (pure CSS linear gradients) */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(125deg, transparent 0%, transparent 42%, #E62429 42.3%, transparent 45%), linear-gradient(305deg, transparent 0%, transparent 46%, #1450C8 46.3%, transparent 49%)',
        }}
      />

      {/* Top-left dramatic silver-red spider web */}
      <svg
        viewBox="0 0 320 320"
        fill="none"
        className="absolute -top-3 -left-3 w-[235px] sm:w-[340px] lg:w-[400px] h-auto opacity-[0.26]"
      >
        <g stroke="#E2E8F0" strokeWidth="1.25" strokeLinecap="round">
          <line x1="0" y1="0" x2="315" y2="18" />
          <line x1="0" y1="0" x2="296" y2="96" />
          <line x1="0" y1="0" x2="255" y2="178" />
          <line x1="0" y1="0" x2="192" y2="246" />
          <line x1="0" y1="0" x2="112" y2="292" />
          <line x1="0" y1="0" x2="24" y2="315" />
          <path d="M58 3Q52 17 53 19Q47 30 46 34Q38 44 34 48Q22 52 20 53Q10 55 4 58" />
          <path d="M116 7Q104 33 107 40Q92 61 91 69Q74 88 67 95Q46 105 39 107Q21 110 9 116" />
          <path d="M178 10Q160 50 165 61Q142 93 139 106Q114 134 103 145Q72 159 61 164Q33 169 13 178" />
          <path d="M242 14Q218 68 224 83Q193 126 190 144Q155 182 140 198Q97 216 82 223Q45 230 18 242" />
          <path d="M304 18Q274 86 282 105Q243 160 239 182Q195 230 176 250Q122 272 103 281Q56 290 22 305" />
        </g>
        {/* Subtle crimson highlight strand */}
        <path
          d="M178 10Q160 50 165 61Q142 93 139 106Q114 134 103 145Q72 159 61 164Q33 169 13 178"
          stroke="#FF2E38"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>

      {/* Top-right mirrored silver-blue spider web */}
      <svg
        viewBox="0 0 320 320"
        fill="none"
        className="absolute -top-3 -right-3 w-[235px] sm:w-[340px] lg:w-[400px] h-auto opacity-[0.26] -scale-x-100"
      >
        <g stroke="#E2E8F0" strokeWidth="1.25" strokeLinecap="round">
          <line x1="0" y1="0" x2="315" y2="18" />
          <line x1="0" y1="0" x2="296" y2="96" />
          <line x1="0" y1="0" x2="255" y2="178" />
          <line x1="0" y1="0" x2="192" y2="246" />
          <line x1="0" y1="0" x2="112" y2="292" />
          <line x1="0" y1="0" x2="24" y2="315" />
          <path d="M58 3Q52 17 53 19Q47 30 46 34Q38 44 34 48Q22 52 20 53Q10 55 4 58" />
          <path d="M116 7Q104 33 107 40Q92 61 91 69Q74 88 67 95Q46 105 39 107Q21 110 9 116" />
          <path d="M178 10Q160 50 165 61Q142 93 139 106Q114 134 103 145Q72 159 61 164Q33 169 13 178" />
          <path d="M242 14Q218 68 224 83Q193 126 190 144Q155 182 140 198Q97 216 82 223Q45 230 18 242" />
          <path d="M304 18Q274 86 282 105Q243 160 239 182Q195 230 176 250Q122 272 103 281Q56 290 22 305" />
        </g>
        <path
          d="M178 10Q160 50 165 61Q142 93 139 106Q114 134 103 145Q72 159 61 164Q33 169 13 178"
          stroke="#3B82F6"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.6"
        />
      </svg>

      {/* Bottom-left bold crimson spider web */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -bottom-3 -left-3 w-[195px] sm:w-[270px] h-auto opacity-[0.22] -scale-y-100"
      >
        <g stroke="#FF3B47" strokeWidth="1.25" strokeLinecap="round">
          <line x1="0" y1="0" x2="255" y2="20" />
          <line x1="0" y1="0" x2="232" y2="92" />
          <line x1="0" y1="0" x2="188" y2="168" />
          <line x1="0" y1="0" x2="112" y2="226" />
          <line x1="0" y1="0" x2="22" y2="252" />
          <path d="M62 5Q55 21 56 24Q45 40 44 45Q29 56 25 58Q14 60 6 62" />
          <path d="M126 10Q112 41 115 48Q92 79 90 91Q60 113 48 119Q26 123 11 128" />
          <path d="M192 15Q171 62 175 74Q141 121 138 140Q92 173 74 182Q40 189 17 195" />
          <path d="M248 19Q221 80 227 96Q183 156 179 181Q119 224 96 236Q52 245 21 250" />
        </g>
      </svg>

      {/* Bottom-right royal-blue spider web */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -bottom-3 -right-3 w-[195px] sm:w-[270px] h-auto opacity-[0.22] -scale-x-100 -scale-y-100"
      >
        <g stroke="#3B82F6" strokeWidth="1.25" strokeLinecap="round">
          <line x1="0" y1="0" x2="255" y2="20" />
          <line x1="0" y1="0" x2="232" y2="92" />
          <line x1="0" y1="0" x2="188" y2="168" />
          <line x1="0" y1="0" x2="112" y2="226" />
          <line x1="0" y1="0" x2="22" y2="252" />
          <path d="M62 5Q55 21 56 24Q45 40 44 45Q29 56 25 58Q14 60 6 62" />
          <path d="M126 10Q112 41 115 48Q92 79 90 91Q60 113 48 119Q26 123 11 128" />
          <path d="M192 15Q171 62 175 74Q141 121 138 140Q92 173 74 182Q40 189 17 195" />
          <path d="M248 19Q221 80 227 96Q183 156 179 181Q119 224 96 236Q52 245 21 250" />
        </g>
      </svg>

      {/* Delicate vertical web thread dropping near top-right on desktop */}
      <svg
        viewBox="0 0 28 190"
        fill="none"
        className="hidden sm:block absolute top-0 right-[11%] w-7 h-[170px] opacity-[0.34]"
      >
        <line x1="14" y1="0" x2="14" y2="150" stroke="#E2E8F0" strokeWidth="1" />
        <g fill="#FF2E38">
          <ellipse cx="14" cy="158" rx="3" ry="3.6" />
          <ellipse cx="14" cy="164.5" rx="3.8" ry="5" />
        </g>
        <g stroke="#E2E8F0" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 158L6 154L5 148" />
          <path d="M11 160L4 159L3 153" />
          <path d="M11 163L4 166L3 173" />
          <path d="M11.5 166L7 171L8 178" />
          <path d="M17 158L22 154L23 148" />
          <path d="M17 160L24 159L25 153" />
          <path d="M17 163L24 166L25 173" />
          <path d="M16.5 166L21 171L20 178" />
        </g>
      </svg>
    </div>
  );
});
