import { NotFoundException, PipeTransform } from '@nestjs/common';
import { isRoomId } from '@pairprep/shared';

/** A malformed room id can never exist, so it is reported as not found. */
export class RoomIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isRoomId(value)) throw new NotFoundException('Room not found');
    return value;
  }
}
