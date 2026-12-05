import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

@Component({
  imports: [RouterLink, RouterLinkActive, MatIconModule, MatListModule, MatDividerModule],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  protected readonly navItems: NavItem[] = [
    { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
    { label: 'Katalog zahtjeva', icon: 'checklist', route: '/katalog' },
    { label: 'Arhiva dokaza', icon: 'inventory_2', route: '/dokazi' },
    { label: 'Export za reviziju', icon: 'download', route: '/export' },
  ];
}
