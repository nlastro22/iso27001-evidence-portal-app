import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  imports: [MatIconModule, MatToolbarModule, MatChipsModule, MatFormFieldModule, MatInputModule],
  selector: 'app-topbar',
  styleUrl: './topbar.scss',
  templateUrl: './topbar.html',
})
export class Topbar {
  protected readonly coverage = 78;
  protected readonly user = { name: 'Marko Horvat', role: 'CISO' };

  protected get initials(): string {
    return this.user.name
      .split(' ')
      .map((part) => part[0])
      .join('');
  }
}
