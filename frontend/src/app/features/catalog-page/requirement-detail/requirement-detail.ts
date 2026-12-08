import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CatalogService } from '../catalog.service';
import { CATEGORIES, Requirement, categoryOf } from '../requirement';
import { RequirementEvidence } from '../../evidence-portal/requirement-evidence/requirement-evidence';

// Kad za zahtjev nema posebnih preporuka, prikažu se ove općenite
const GENERIC_SUGGESTIONS = [
  'Odobrena politika ili postupak koji pokriva ovaj zahtjev',
  'Zapis o provedbi (izvještaj, screenshot ili konfiguracija) s datumom',
  'Atestacija vlasnika s datumom zadnjeg i sljedećeg pregleda',
];

@Component({
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, RequirementEvidence],
  selector: 'app-requirement-detail',
  styleUrl: './requirement-detail.scss',
  templateUrl: './requirement-detail.html',
})
export class RequirementDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(CatalogService);

  protected readonly requirement = signal<Requirement | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly category = computed(() => {
    const r = this.requirement();
    return r ? CATEGORIES.find((c) => c.key === categoryOf(r))! : null;
  });

  // Preporučeni dokazi za ovaj zahtjev (ili općenite ako ih nema)
  protected readonly suggestions = computed(() => {
    const list = this.requirement()?.suggestions ?? [];
    return list.length ? list : GENERIC_SUGGESTIONS;
  });

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.loading.set(true);
          this.error.set(null);
          return this.catalogService.getRequirement(params.get('id')!);
        }),
      )
      .subscribe({
        next: (requirement) => {
          this.requirement.set(requirement);
          this.loading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(
            err.status === 404
              ? 'Zahtjev s ovom oznakom ne postoji.'
              : 'Zahtjev nije moguće učitati. Je li backend pokrenut?',
          );
          this.loading.set(false);
        },
      });
  }
}
