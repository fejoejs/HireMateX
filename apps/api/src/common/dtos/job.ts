import { IsEmail, IsObject, IsNotEmpty } from 'class-validator';

export class UpdateFiltersDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsObject()
  @IsNotEmpty()
  filters: any;
}
