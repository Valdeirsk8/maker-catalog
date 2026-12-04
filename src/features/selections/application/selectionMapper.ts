import type { LocalDate } from '@shared/domain/LocalDate';
import type { Selection } from '../domain/Selection';
import { selectionFileName } from '../domain/SelectionFileName';
import type { SelectionDTO } from './SelectionsService';

export function fileNameOf(selection: Selection): string {
  return selectionFileName(selection.title, selection.firstName, selection.code);
}

/** `existing`: ids dos produtos que estão no catálogo hoje. */
export function toSelectionDTO(selection: Selection, existing: ReadonlySet<string>, today: LocalDate): SelectionDTO {
  return {
    id: selection.id,
    code: selection.code,
    label: selection.label,
    title: selection.title,
    customerId: selection.customerId,
    recipientName: selection.recipientName,
    firstName: selection.firstName,
    validUntil: selection.validUntil.iso,
    orderBy: selection.orderBy?.iso ?? null,
    pinned: selection.pinned,
    createdAt: selection.createdAt.iso,
    expired: selection.isExpired(today),
    missingCount: selection.missingCount(existing),
    items: selection.items.map((i) => ({
      position: i.position,
      productId: i.productId,
      productName: i.productName,
      priceCents: i.price.cents,
      exists: !!i.productId && existing.has(i.productId)
    })),
    fileName: fileNameOf(selection)
  };
}
