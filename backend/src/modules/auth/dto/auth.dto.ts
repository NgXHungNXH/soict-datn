import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'gvhd@datn.edu.vn', description: 'Email hoặc MSSV (với sinh viên)' })
  @IsString({ message: 'Vui lòng nhập Email hoặc MSSV' })
  @MinLength(3, { message: 'Vui lòng nhập Email hoặc MSSV' })
  email: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu tối thiểu 6 ký tự' })
  password: string;

  @ApiPropertyOptional({ enum: ['ADVISOR', 'STUDENT'] })
  @IsOptional()
  @IsIn(['ADVISOR', 'STUDENT'])
  portalRole?: 'ADVISOR' | 'STUDENT';
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  currentPassword: string;

  @ApiProperty({ example: 'MatKhauMoi@2026' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu mới tối thiểu 6 ký tự' })
  newPassword: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'gv.moi@soict.hust.edu.vn' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu tối thiểu 6 ký tự' })
  password: string;

  @ApiProperty({ example: 'TS. Nguyễn Văn B' })
  @IsString()
  @MinLength(2, { message: 'Họ tên không được để trống' })
  fullName: string;

  @ApiPropertyOptional({ enum: ['ADVISOR', 'STUDENT'], default: 'ADVISOR' })
  @IsOptional()
  @IsIn(['ADVISOR', 'STUDENT'])
  role?: 'ADVISOR' | 'STUDENT';

  @ApiPropertyOptional({ example: '20225001' })
  @IsOptional()
  @IsString()
  studentCode?: string;
}

export class VerifyEmailDto {
  @ApiProperty({ example: 'gv.moi@soict.hust.edu.vn' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @ApiProperty({ example: '123456' })
  @IsString({ message: 'Vui lòng nhập mã xác nhận 6 chữ số' })
  @MinLength(6, { message: 'Mã xác nhận gồm 6 chữ số' })
  code: string;
}

export class ResendVerificationDto {
  @ApiProperty({ example: 'gv.moi@soict.hust.edu.vn' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;
}
