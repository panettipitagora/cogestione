import type { BracketMatchNode, TabelloneTorneo } from '../types';

export const SUBROWS_PER_UNIT = 4;

/**
 * Literal Tailwind v4 grid-row-start utility lookup so the static CSS scanner
 * emits every needed class without requiring inline `style={{ top }}` rules.
 */
export const ROW_START_CLASSES = [
  'row-start-1', 'row-start-2', 'row-start-3', 'row-start-4', 'row-start-5',
  'row-start-6', 'row-start-7', 'row-start-8', 'row-start-9', 'row-start-10',
  'row-start-11', 'row-start-12', 'row-start-13', 'row-start-14', 'row-start-15',
  'row-start-16', 'row-start-17', 'row-start-18', 'row-start-19', 'row-start-20',
  'row-start-21', 'row-start-22', 'row-start-23', 'row-start-24', 'row-start-25',
  'row-start-26', 'row-start-27', 'row-start-28', 'row-start-29', 'row-start-30',
  'row-start-31', 'row-start-32', 'row-start-33', 'row-start-34', 'row-start-35',
  'row-start-36', 'row-start-37', 'row-start-38', 'row-start-39', 'row-start-40',
  'row-start-41', 'row-start-42', 'row-start-43', 'row-start-44', 'row-start-45',
  'row-start-46', 'row-start-47', 'row-start-48', 'row-start-49', 'row-start-50',
  'row-start-51', 'row-start-52', 'row-start-53', 'row-start-54', 'row-start-55',
  'row-start-56', 'row-start-57', 'row-start-58', 'row-start-59', 'row-start-60',
  'row-start-61', 'row-start-62', 'row-start-63', 'row-start-64', 'row-start-65',
  'row-start-66', 'row-start-67', 'row-start-68', 'row-start-69', 'row-start-70',
  'row-start-71', 'row-start-72', 'row-start-73', 'row-start-74', 'row-start-75',
  'row-start-76', 'row-start-77', 'row-start-78', 'row-start-79', 'row-start-80',
  'row-start-81', 'row-start-82', 'row-start-83', 'row-start-84', 'row-start-85',
  'row-start-86', 'row-start-87', 'row-start-88', 'row-start-89', 'row-start-90',
  'row-start-91', 'row-start-92', 'row-start-93', 'row-start-94', 'row-start-95',
  'row-start-96',
] as const;

export interface BracketEdge {
  id: string;
  sourceId: string;
  targetId: string;
  targetSlot: 'slotA' | 'slotB' | 'center';
  sourceRound: number;
  targetRound: number;
  isWinningPath: boolean;
  isLivePath: boolean;
}

export interface BracketLayoutResult {
  roundIndices: number[];
  nodesByRound: Record<number, BracketMatchNode[]>;
  edges: BracketEdge[];
  startSubRowById: Record<string, number>;
  rowStartClassById: Record<string, string>;
  championStartSubRow: number;
  championRowStartClass: string;
  totalSubRows: number;
  canUseGrid: boolean;
}

export function getRowStartClass(zeroBasedSubRow: number): string | null {
  if (zeroBasedSubRow < 0 || zeroBasedSubRow >= ROW_START_CLASSES.length) {
    return null;
  }
  return ROW_START_CLASSES[zeroBasedSubRow];
}

export function computeBracketLayout(bracket: TabelloneTorneo): BracketLayoutResult {
  const nodesByRound: Record<number, BracketMatchNode[]> = {};
  const nodeById = new Map<string, BracketMatchNode>();

  for (const node of bracket.nodes) {
    nodeById.set(node.id, node);
    if (!nodesByRound[node.roundIndex]) {
      nodesByRound[node.roundIndex] = [];
    }
    nodesByRound[node.roundIndex].push(node);
  }

  const roundIndices = Object.keys(nodesByRound)
    .map(Number)
    .sort((a, b) => a - b);

  for (const r of roundIndices) {
    nodesByRound[r].sort((a, b) => a.matchIndex - b.matchIndex);
  }

  const lastRound = roundIndices[roundIndices.length - 1] ?? 0;
  const edges: BracketEdge[] = [];
  const feedersByTarget = new Map<
    string,
    { slotA: BracketMatchNode[]; slotB: BracketMatchNode[] }
  >();

  for (const node of bracket.nodes) {
    feedersByTarget.set(node.id, { slotA: [], slotB: [] });
  }

  for (const rIdxPos of roundIndices.keys()) {
    const r = roundIndices[rIdxPos];
    const nextR = roundIndices[rIdxPos + 1];
    for (const node of nodesByRound[r]) {
      let targetNode: BracketMatchNode | undefined;
      let targetSlot: 'slotA' | 'slotB' =
        node.nextSlotSide ?? (node.matchIndex % 2 === 0 ? 'slotA' : 'slotB');

      if (node.nextNodeId && nodeById.has(node.nextNodeId)) {
        const candidate = nodeById.get(node.nextNodeId)!;
        if (candidate.roundIndex > node.roundIndex) {
          targetNode = candidate;
          targetSlot = node.nextSlotSide ?? (node.matchIndex % 2 === 0 ? 'slotA' : 'slotB');
        }
      } else if (nextR !== undefined && nextR === r + 1) {
        const candidate = nodesByRound[nextR].find(
          (cand) => cand.matchIndex === Math.floor(node.matchIndex / 2)
        );
        if (candidate) {
          targetNode = candidate;
          targetSlot = node.matchIndex % 2 === 0 ? 'slotA' : 'slotB';
        }
      }

      if (targetNode) {
        const bucket = feedersByTarget.get(targetNode.id)!;
        if (targetSlot === 'slotA') {
          bucket.slotA.push(node);
        } else {
          bucket.slotB.push(node);
        }
        edges.push({
          id: `${node.id}->${targetNode.id}:${targetSlot}`,
          sourceId: node.id,
          targetId: targetNode.id,
          targetSlot,
          sourceRound: node.roundIndex,
          targetRound: targetNode.roundIndex,
          isWinningPath: Boolean(node.winnerSlot),
          isLivePath: node.stato === 'live',
        });
      } else if (node.roundIndex === lastRound) {
        edges.push({
          id: `${node.id}->__CHAMPION__`,
          sourceId: node.id,
          targetId: '__CHAMPION__',
          targetSlot: 'center',
          sourceRound: node.roundIndex,
          targetRound: lastRound + 1,
          isWinningPath: Boolean(node.winnerSlot),
          isLivePath: node.stato === 'live',
        });
      }
    }
  }

  // Recursive leaf-walk from the final round backward so parents align vertically
  // with their exact feeder subtrees and skip-round channels remain clear.
  const rowUnitById = new Map<string, number>();
  const visiting = new Set<string>();
  let nextLeafUnit = 0;

  const sortFeeders = (list: BracketMatchNode[]) =>
    [...list].sort((a, b) =>
      a.roundIndex !== b.roundIndex ? a.roundIndex - b.roundIndex : a.matchIndex - b.matchIndex
    );

  const placeSubtree = (node: BracketMatchNode): number => {
    const existing = rowUnitById.get(node.id);
    if (existing !== undefined) return existing;
    if (visiting.has(node.id)) {
      const assigned = nextLeafUnit++;
      rowUnitById.set(node.id, assigned);
      return assigned;
    }

    visiting.add(node.id);
    const bucket = feedersByTarget.get(node.id);
    const orderedFeeders = [
      ...sortFeeders(bucket?.slotA ?? []),
      ...sortFeeders(bucket?.slotB ?? []),
    ];

    let unit: number;
    if (orderedFeeders.length === 0) {
      unit = nextLeafUnit++;
    } else {
      const childUnits = orderedFeeders.map((child) => placeSubtree(child));
      const minChild = Math.min(...childUnits);
      const maxChild = Math.max(...childUnits);
      unit = (minChild + maxChild) / 2;
    }

    visiting.delete(node.id);
    rowUnitById.set(node.id, unit);
    return unit;
  };

  for (let i = roundIndices.length - 1; i >= 0; i -= 1) {
    const r = roundIndices[i];
    for (const node of nodesByRound[r]) {
      if (!rowUnitById.has(node.id)) {
        placeSubtree(node);
      }
    }
  }

  // Snap to integer sub-rows and enforce collision-free vertical separation per column.
  const startSubRowById: Record<string, number> = {};
  const rowStartClassById: Record<string, string> = {};
  let maxStartSubRow = 0;
  let canUseGrid = roundIndices.length > 0;

  for (const r of roundIndices) {
    const sortedCol = [...nodesByRound[r]].sort((a, b) => {
      const ua = rowUnitById.get(a.id) ?? 0;
      const ub = rowUnitById.get(b.id) ?? 0;
      return ua !== ub ? ua - ub : a.matchIndex - b.matchIndex;
    });
    nodesByRound[r] = sortedCol;

    let prevSubRow = -SUBROWS_PER_UNIT;
    for (const node of sortedCol) {
      const rawUnit = rowUnitById.get(node.id) ?? 0;
      const snapped = Math.round(rawUnit * SUBROWS_PER_UNIT);
      const safeSubRow = Math.max(0, snapped, prevSubRow + SUBROWS_PER_UNIT);
      prevSubRow = safeSubRow;
      startSubRowById[node.id] = safeSubRow;
      if (safeSubRow > maxStartSubRow) {
        maxStartSubRow = safeSubRow;
      }
      const cls = getRowStartClass(safeSubRow);
      if (cls) {
        rowStartClassById[node.id] = cls;
      } else {
        canUseGrid = false;
      }
    }
  }

  const finalNodes = nodesByRound[lastRound] ?? [];
  const championStartSubRow =
    finalNodes.length > 0
      ? Math.round(
          finalNodes.reduce((sum, n) => sum + (startSubRowById[n.id] ?? 0), 0) /
            finalNodes.length
        )
      : 0;
  const championCls = getRowStartClass(championStartSubRow) ?? 'row-start-1';
  if (!getRowStartClass(championStartSubRow)) {
    canUseGrid = false;
  }

  return {
    roundIndices,
    nodesByRound,
    edges,
    startSubRowById,
    rowStartClassById,
    championStartSubRow,
    championRowStartClass: championCls,
    totalSubRows: Math.max(SUBROWS_PER_UNIT, maxStartSubRow + SUBROWS_PER_UNIT),
    canUseGrid,
  };
}

/**
 * Generates an SVG rounded orthogonal elbow path between (x1, y1) and (x2, y2),
 * bending cleanly at xElbow inside the column gutter.
 */
export function buildRoundedElbowPath(
  x1: number,
  y1: number,
  xElbow: number,
  x2: number,
  y2: number,
  cornerRadius = 8
): string {
  const rx1 = Math.round(x1 * 10) / 10;
  const ry1 = Math.round(y1 * 10) / 10;
  const rx2 = Math.round(x2 * 10) / 10;
  const ry2 = Math.round(y2 * 10) / 10;
  const rElbow = Math.round(xElbow * 10) / 10;

  if (Math.abs(ry2 - ry1) < 1.5) {
    return `M ${rx1} ${ry1} L ${rx2} ${ry2}`;
  }

  const maxHorizBefore = Math.max(0, rElbow - rx1);
  const maxHorizAfter = Math.max(0, rx2 - rElbow);
  const maxVertHalf = Math.abs(ry2 - ry1) / 2;
  const r = Math.max(
    0,
    Math.min(cornerRadius, maxHorizBefore, maxHorizAfter, maxVertHalf)
  );

  if (r < 1) {
    return `M ${rx1} ${ry1} L ${rElbow} ${ry1} L ${rElbow} ${ry2} L ${rx2} ${ry2}`;
  }

  const dir = ry2 > ry1 ? 1 : -1;
  return `M ${rx1} ${ry1} L ${rElbow - r} ${ry1} Q ${rElbow} ${ry1} ${rElbow} ${
    ry1 + dir * r
  } L ${rElbow} ${ry2 - dir * r} Q ${rElbow} ${ry2} ${rElbow + r} ${ry2} L ${rx2} ${ry2}`;
}
