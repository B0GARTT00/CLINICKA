import { IsEmail, IsEnum, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../../auth/constants/roles';

export class CreateUserDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@clinicka.local',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Account password (minimum 8 characters)',
    example: 'SecurePass123!',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({
    description: 'Full name to display in the system',
    example: 'Jane Doe',
  })
  @IsString()
  @Matches(/\S/, { message: 'Full name is required.' })
  displayName!: string;

  @ApiProperty({
    description: 'System role assigned to the user',
    enum: UserRole,
    example: UserRole.CLINIC_NURSE,
  })
  @IsEnum(UserRole)
  role!: UserRole;
}

